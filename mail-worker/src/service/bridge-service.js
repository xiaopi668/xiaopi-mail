import { and, asc, eq, gt, inArray, ne, sql } from 'drizzle-orm';
import orm from '../entity/orm';
import email from '../entity/email';
import account from '../entity/account';
import { star } from '../entity/star';
import folder from '../entity/folder';
import BizError from '../error/biz-error';
import { emailConst, isDel } from '../const/entity-const';
import { t } from '../i18n/i18n';

// 协议桥（mail-relay 的 SMTP / IMAP / POP3）专用读取面。
//
// 设计约束：
// 1. UID 直接复用 email.email_id —— AUTOINCREMENT 保证单调、不复用，天然满足 IMAP UID 语义。
// 2. mailbox 用 "<type>:<accountId|all|folderId>" 表达，避免云端"收件/发件 + 多邮箱"二维模型丢失信息。
//    type 2 是用户自定义文件夹（mailbox = "2:<folderId>"），不分收发。
// 3. 只返回 IMAP 需要的形状（uid/size/flags/内部日期/信封），一次请求替代桥端的多次拼接。

const MAILBOX_RE = /^([012]):(all|\d+)$/;
const MAX_LIMIT = 200;
// 自定义文件夹作用域的 type 值（与 mailboxes 里返回的 type 保持一致）
const FOLDER_MAILBOX_TYPE = 2;

function parseAddressList(value, fallback) {
	if (value) {
		try {
			const parsed = JSON.parse(value);
			if (Array.isArray(parsed) && parsed.length > 0) {
				return parsed.map((item) => ({
					name: item?.name ?? '',
					address: item?.address ?? ''
				}));
			}
		} catch {
			// 存量数据可能是非 JSON，退回 fallback
		}
	}
	return fallback ? [fallback] : [];
}

const bridgeService = {

	parseMailbox(mailbox) {
		const matched = MAILBOX_RE.exec(String(mailbox ?? ''));
		if (!matched) {
			throw new BizError(t('bridgeBadMailbox'), 400);
		}
		const type = Number(matched[1]);
		const target = matched[2];

		// 2: 必须带具体 folderId，"2:all" 与 "2:0" 都不是合法目录
		if (type === FOLDER_MAILBOX_TYPE) {
			const folderId = Number(target);
			if (target === 'all' || !Number.isInteger(folderId) || folderId <= 0) {
				throw new BizError(t('bridgeBadMailbox'), 400);
			}
			return { type, accountId: null, folderId };
		}

		return {
			type,
			accountId: target === 'all' ? null : Number(target),
			folderId: null
		};
	},

	scopeConditions(userId, { type, accountId, folderId }) {
		// 草稿只存在于 IMAP 侧（APPEND 落库），不进 INBOX / Sent。
		// 已注销邮箱（account.is_del = 1）的存量邮件同样排除，与上游 email/list 的 join 过滤对齐。
		// 自定义文件夹（type 2）不分收发，只按 folder_id 收窄，其余过滤（草稿、注销邮箱）照旧生效。
		const conditions = [
			eq(email.userId, userId),
			eq(email.draft, 0),
			sql`EXISTS (SELECT 1 FROM account a WHERE a.account_id = ${email.accountId} AND a.is_del = ${isDel.NORMAL})`
		];
		if (type === FOLDER_MAILBOX_TYPE) {
			conditions.push(eq(email.folderId, folderId));
		} else {
			conditions.push(eq(email.type, type));
		}
		if (accountId !== null) {
			conditions.push(eq(email.accountId, accountId));
		}
		return conditions;
	},

	// 目录列表：INBOX / Sent 两个聚合目录 + 每个邮箱自己的收发目录
	async mailboxes(c, userId) {
		const accounts = await orm(c)
			.select()
			.from(account)
			.where(and(eq(account.userId, userId), eq(account.isDel, isDel.NORMAL)))
			.orderBy(asc(account.sort), asc(account.accountId))
			.all();

		const list = [
			{ id: '0:all', name: 'INBOX', type: emailConst.type.RECEIVE, accountId: null },
			{ id: '1:all', name: 'Sent', type: emailConst.type.SEND, accountId: null }
		];

		for (const row of accounts) {
			list.push({
				id: `0:${row.accountId}`,
				name: `INBOX/${row.email}`,
				type: emailConst.type.RECEIVE,
				accountId: row.accountId,
				address: row.email
			});
			list.push({
				id: `1:${row.accountId}`,
				name: `Sent/${row.email}`,
				type: emailConst.type.SEND,
				accountId: row.accountId,
				address: row.email
			});
		}

		// 用户自定义文件夹：id 固定 "2:<folderId>"，与 email/folder 的 folderId 一致。
		// 文件夹挂在单个邮箱下，所以 IMAP 里用 "<地址>/<文件夹名>" 作显示名，
		// 否则两个邮箱下都有"账单"时客户端无从区分。
		const folders = await orm(c)
			.select({
				folderId: folder.folderId,
				name: folder.name,
				accountId: folder.accountId,
				address: account.email
			})
			.from(folder)
			.leftJoin(account, eq(account.accountId, folder.accountId))
			.where(eq(folder.userId, userId))
			.orderBy(asc(folder.sort), asc(folder.folderId))
			.all();

		for (const row of folders) {
			list.push({
				id: `${FOLDER_MAILBOX_TYPE}:${row.folderId}`,
				name: row.address ? `${row.address}/${row.name}` : row.name,
				type: FOLDER_MAILBOX_TYPE,
				folderId: row.folderId,
				accountId: row.accountId
			});
		}

		return list;
	},

	// SELECT 所需的 UID 状态。uidValidity 固定为 1：email_id 不复用，只有整库重建才会变。
	async uidState(c, userId, params) {
		const scope = this.parseMailbox(params.mailbox);
		const conditions = this.scopeConditions(userId, scope);

		const maxRow = await orm(c)
			.select({ maxUid: sql`COALESCE(MAX(${email.emailId}), 0)` })
			.from(email)
			.where(and(...conditions))
			.get();

		const totalRow = await orm(c)
			.select({ total: sql`COUNT(*)` })
			.from(email)
			.where(and(
				...conditions,
				eq(email.isDel, isDel.NORMAL),
				ne(email.status, emailConst.status.SAVING)
			))
			.get();

		return {
			uidValidity: 1,
			uidNext: Number(maxRow?.maxUid ?? 0) + 1,
			messages: Number(totalRow?.total ?? 0)
		};
	},

	// 增量取信：sinceUid 之后按 uid 升序，桥端一次拿到 flag/大小/信封
	async messages(c, userId, params) {
		const scope = this.parseMailbox(params.mailbox);
		const limit = Math.min(Math.max(Number(params.limit) || 100, 1), MAX_LIMIT);
		const sinceUid = Number(params.sinceUid) || 0;

		const conditions = [
			...this.scopeConditions(userId, scope),
			eq(email.isDel, isDel.NORMAL),
			ne(email.status, emailConst.status.SAVING)
		];
		if (sinceUid > 0) {
			conditions.push(gt(email.emailId, sinceUid));
		}

		const rows = await orm(c)
			.select({
				uid: email.emailId,
				size: email.rawSize,
				internalDate: email.createTime,
				subject: email.subject,
				fromName: email.name,
				fromAddress: email.sendEmail,
				toName: email.toName,
				toAddress: email.toEmail,
				recipient: email.recipient,
				cc: email.cc,
				messageId: email.messageId,
				unread: email.unread,
				answered: email.answered,
				starred: star.emailId
			})
			.from(email)
			.leftJoin(star, and(eq(star.emailId, email.emailId), eq(star.userId, userId)))
			.where(and(...conditions))
			.orderBy(asc(email.emailId))
			.limit(limit)
			.all();

		return rows.map((row) => ({
			uid: row.uid,
			size: row.size,
			internalDate: row.internalDate,
			subject: row.subject ?? '',
			from: { name: row.fromName ?? '', address: row.fromAddress ?? '' },
			to: parseAddressList(row.recipient, {
				name: row.toName ?? '',
				address: row.toAddress ?? ''
			}),
			cc: parseAddressList(row.cc),
			messageId: row.messageId ?? '',
			flags: {
				seen: row.unread === 1,
				answered: row.answered === 1,
				starred: row.starred !== null && row.starred !== undefined
			}
		}));
	},

	// 批量改 flag：只允许改本人的邮件（userId 参与 WHERE）
	async setFlags(c, userId, params) {
		const uids = Array.isArray(params.uids)
			? params.uids.map(Number).filter((uid) => Number.isInteger(uid) && uid > 0)
			: [];

		if (uids.length === 0) {
			return { updated: 0 };
		}

		const patch = {};
		if (typeof params.seen === 'boolean') {
			patch.unread = params.seen ? 1 : 0;
		}
		if (typeof params.answered === 'boolean') {
			patch.answered = params.answered ? 1 : 0;
		}
		if (Object.keys(patch).length === 0) {
			return { updated: 0 };
		}

		const res = await orm(c)
			.update(email)
			.set(patch)
			.where(and(eq(email.userId, userId), inArray(email.emailId, uids)))
			.run();

		return { updated: Number(res?.meta?.changes ?? 0) };
	}
};

export default bridgeService;
