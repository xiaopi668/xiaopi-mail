import BizError from '../error/biz-error';
import orm from '../entity/orm';
import folder from '../entity/folder';
import email from '../entity/email';
import { and, asc, count, eq, gt } from 'drizzle-orm';
import accountService from './account-service';
import { isDel } from '../const/entity-const';
import { t } from '../i18n/i18n';

// 自定义文件夹：挂在单个邮箱（account）下。所有读写都用 user_id 收窄，
// 任何路径都不允许碰到别人的文件旁；不存在与不属于自己返回同一个错误，避免用 id 探测他人数据。
const MAX_FOLDER = 20;
const NAME_MAX_LEN = 40;

const folderService = {

	// trim 后为空 → folderNameEmpty；超过 40 字直接截断（不报错）
	normalizeName(name) {
		const value = String(name ?? '').trim();
		if (!value) {
			throw new BizError(t('folderNameEmpty'), 400);
		}
		return value.slice(0, NAME_MAX_LEN);
	},

	async selectOwned(c, folderId, userId) {
		const id = Number(folderId);
		if (!Number.isInteger(id) || id <= 0) {
			return null;
		}
		const row = await orm(c)
			.select({ folderId: folder.folderId, name: folder.name, accountId: folder.accountId })
			.from(folder)
			.where(and(
				eq(folder.folderId, id),
				eq(folder.userId, userId)))
			.get();
		return row ?? null;
	},

	async assertOwned(c, folderId, userId) {
		const row = await this.selectOwned(c, folderId, userId);
		if (!row) {
			throw new BizError(t('folderNotExist'), 400);
		}
		return row;
	},

	async countByAccount(c, userId, accountId) {
		const row = await orm(c)
			.select({ total: count() })
			.from(folder)
			.where(and(
				eq(folder.userId, userId),
				eq(folder.accountId, accountId)))
			.get();
		return Number(row?.total ?? 0);
	},

	// 邮箱必须属于当前用户且未注销，否则不允许在其下建文件夹
	async assertAccount(c, accountId, userId) {
		const id = Number(accountId);
		if (!Number.isInteger(id) || id <= 0) {
			throw new BizError(t('folderAccountInvalid'), 400);
		}
		const row = await accountService.selectById(c, id);
		if (!row || Number(row.userId) !== Number(userId) || row.isDel === isDel.DELETE) {
			throw new BizError(t('folderAccountInvalid'), 400);
		}
		return row;
	},

	// 同用户重名（忽略大小写与首尾空白）；excludeFolderId 用于改名时排除自己
	async existsName(c, userId, accountId, name, excludeFolderId = 0) {
		const rows = await orm(c)
			.select({ folderId: folder.folderId, name: folder.name, accountId: folder.accountId })
			.from(folder)
			.where(and(
				eq(folder.userId, userId),
				eq(folder.accountId, accountId)))
			.all();
		const target = name.toLowerCase();
		return rows.some(row => Number(row.folderId) !== Number(excludeFolderId)
			&& String(row.name ?? '').trim().toLowerCase() === target);
	},

	// 列表：按 sort, folder_id 升序；total 只数 is_del = 0 的邮件
	async list(c, userId, accountId) {
		const scopedAccountId = Number(accountId);
		const conditions = [eq(folder.userId, userId)];
		if (Number.isInteger(scopedAccountId) && scopedAccountId > 0) {
			conditions.push(eq(folder.accountId, scopedAccountId));
		}

		const rows = await orm(c)
			.select({
				folderId: folder.folderId,
				name: folder.name,
				accountId: folder.accountId,
				sort: folder.sort
			})
			.from(folder)
			.where(and(...conditions))
			.orderBy(asc(folder.sort), asc(folder.folderId))
			.all();

		const countRows = await orm(c)
			.select({ folderId: email.folderId, total: count() })
			.from(email)
			.where(and(
				eq(email.userId, userId),
				eq(email.isDel, isDel.NORMAL),
				gt(email.folderId, 0)))
			.groupBy(email.folderId)
			.all();

		const totalMap = new Map(countRows.map(row => [Number(row.folderId), Number(row.total)]));

		return rows.map(row => ({
			folderId: row.folderId,
			name: row.name,
			accountId: Number(row.accountId),
			sort: row.sort,
			total: totalMap.get(Number(row.folderId)) ?? 0
		}));
	},

	async add(c, params, userId) {
		const name = this.normalizeName(params?.name);
		const accountRow = await this.assertAccount(c, params?.accountId, userId);
		const accountId = Number(accountRow.accountId);

		if (await this.existsName(c, userId, accountId, name)) {
			throw new BizError(t('folderNameExists'), 400);
		}

		if (await this.countByAccount(c, userId, accountId) >= MAX_FOLDER) {
			throw new BizError(t('folderLimit'), 400);
		}

		const row = await orm(c)
			.insert(folder)
			.values({ userId, accountId, name })
			.returning({ folderId: folder.folderId })
			.get();

		return { folderId: row.folderId, name, accountId };
	},

	async rename(c, params, userId) {
		const row = await this.assertOwned(c, params?.folderId, userId);
		const name = this.normalizeName(params?.name);

		if (await this.existsName(c, userId, row.accountId, name, row.folderId)) {
			throw new BizError(t('folderNameExists'), 400);
		}

		await orm(c)
			.update(folder)
			.set({ name })
			.where(and(
				eq(folder.folderId, row.folderId),
				eq(folder.userId, userId)))
			.run();

		return { folderId: row.folderId, name };
	},

	// 删除文件夹：该文件夹下的邮件 folder_id 批量置 0（回到未归档），邮件本身不删
	async delete(c, params, userId) {
		const row = await this.assertOwned(c, params?.folderId, userId);

		await orm(c)
			.update(email)
			.set({ folderId: 0 })
			.where(and(
				eq(email.userId, userId),
				eq(email.folderId, row.folderId)))
			.run();

		await orm(c)
			.delete(folder)
			.where(and(
				eq(folder.folderId, row.folderId),
				eq(folder.userId, userId)))
			.run();
	}
};

export default folderService;
