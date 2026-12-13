import { SELF, env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { dbInit } from '../src/init/init.js';

const ADMIN = 'admin@example.com';
const PASSWORD = 'test-password-123';

const JSON_HEADERS = { 'Content-Type': 'application/json' };
// 默认语言由 accept-language 决定，要中文文案就显式带上
const ZH_JSON_HEADERS = { 'Content-Type': 'application/json', 'Accept-Language': 'zh-CN' };
const ZH_HEADERS = { 'Accept-Language': 'zh-CN' };

// src/i18n/zh.js 里的顶层 key，用来锁定 message 真的被翻译过
const FOLDER_NAME_EMPTY_ZH = '文件夹名称不能为空';
const FOLDER_NAME_EXISTS_ZH = '文件夹名称已存在';
const FOLDER_LIMIT_ZH = '文件夹数量已达上限';
const FOLDER_NOT_EXIST_ZH = '文件夹不存在';

function api(path, init) {
	return SELF.fetch(`https://mail.test${path}`, init);
}

async function read(path, init) {
	return (await api(path, init)).json();
}

async function login() {
	await api('/api/setting/websiteConfig');
	const body = await read('/api/login', {
		method: 'POST',
		headers: JSON_HEADERS,
		body: JSON.stringify({ email: ADMIN, password: PASSWORD })
	});
	expect(body.code).toBe(200);
	return body.data.token;
}

function get(path, token) {
	return read(path, { headers: { Authorization: token } });
}

function post(path, token, payload, extraHeaders = {}) {
	return read(path, {
		method: 'POST',
		headers: { Authorization: token, ...JSON_HEADERS, ...extraHeaders },
		body: JSON.stringify(payload)
	});
}

function put(path, token, payload, extraHeaders = {}) {
	return read(path, {
		method: 'PUT',
		headers: { Authorization: token, ...JSON_HEADERS, ...extraHeaders },
		body: JSON.stringify(payload)
	});
}

function del(path, token, extraHeaders = {}) {
	return read(path, { method: 'DELETE', headers: { Authorization: token, ...extraHeaders } });
}

async function seedEmail({
	userId = 1,
	accountId = 1,
	type = 0,
	status = 0,
	subject = 'seed',
	rawSize = 1024,
	unread = 0,
	answered = 0,
	draft = 0,
	folderId = 0,
	isDel = 0
} = {}) {
	const res = await env.db
		.prepare(
			`INSERT INTO email (send_email, name, account_id, user_id, subject, content, type, status,
			 unread, answered, draft, raw_size, to_email, to_name, recipient, folder_id, is_del)
			 VALUES ('alice@sender.test', 'Alice', ?, ?, ?, '<p>hi</p>', ?, ?, ?, ?, ?, ?, ?, 'x', ?, ?, ?)`
		)
		.bind(
			accountId, userId, subject, type, status,
			unread, answered, draft, rawSize, ADMIN,
			JSON.stringify([{ name: 'x', address: ADMIN }]), folderId, isDel
		)
		.run();
	return res.meta.last_row_id;
}

async function insertAccount(accountId, email, userId = 1) {
	await env.db
		.prepare('INSERT INTO account (account_id, email, name, user_id, is_del) VALUES (?, ?, ?, ?, 0)')
		.bind(accountId, email, email.split('@')[0], userId)
		.run();
}

async function insertForeignFolder(name = 'foreign') {
	const res = await env.db
		.prepare(`INSERT INTO folder (user_id, name) VALUES (99, ?)`)
		.bind(name)
		.run();
	return res.meta.last_row_id;
}

describe('自定义文件夹 /api/folder/*', () => {
	let token;

	beforeAll(async () => {
		// 建表是幂等的；显式跑一次，保证 v3_9DB 一定被执行过
		await dbInit.init({ env });
	});

	beforeEach(async () => {
		await api('/api/setting/websiteConfig');
		await env.db.prepare('DELETE FROM email').run();
		await env.db.prepare('DELETE FROM folder').run();
		await env.db.prepare('DELETE FROM account WHERE account_id <> 1').run();
		token = await login();
	});

	it('文件夹挂在邮箱下：同名文件夹可在两个邮箱各建一个', async () => {
		await insertAccount(2, 'second@example.com');

		const first = await post('/api/folder/add', token, { accountId: 1, name: '账单' });
		expect(first.code).toBe(200);

		// 同一邮箱重名 → 拒绝
		const dup = await post('/api/folder/add', token, { accountId: 1, name: '账单' }, ZH_JSON_HEADERS);
		expect(dup.code).toBe(400);

		// 换一个邮箱，同名允许
		const second = await post('/api/folder/add', token, { accountId: 2, name: '账单' });
		expect(second.code).toBe(200);
		expect(second.data.accountId).toBe(2);

		const list1 = await get('/api/folder/list?accountId=1', token);
		expect(list1.data).toHaveLength(1);
		expect(list1.data[0].accountId).toBe(1);

		const list2 = await get('/api/folder/list?accountId=2', token);
		expect(list2.data).toHaveLength(1);
		expect(list2.data[0].accountId).toBe(2);
		expect(list2.data[0].name).toBe('账单');
	});

	it('跨邮箱移动：拒绝（folderAccountMismatch），邮件不动', async () => {
		await insertAccount(2, 'second@example.com');
		const folderOfSecond = await post('/api/folder/add', token, { accountId: 2, name: '项目' });
		const mailOfFirst = await seedEmail({ accountId: 1, subject: 'a1' });

		const res = await put('/api/email/move', token, {
			emailIds: [mailOfFirst],
			folderId: folderOfSecond.data.folderId
		}, ZH_JSON_HEADERS);

		expect(res.code).toBe(400);
		expect(res.message).toContain('同一个邮箱');

		const row = await env.db
			.prepare('SELECT folder_id FROM email WHERE email_id = ?')
			.bind(mailOfFirst)
			.first();
		expect(row.folder_id).toBe(0);
	});

	it('建文件夹时校验邮箱归属：他人邮箱 → folderAccountInvalid', async () => {
		await insertAccount(3, 'other@example.com', 99);

		const res = await post('/api/folder/add', token, { accountId: 3, name: 'x' }, ZH_JSON_HEADERS);
		expect(res.code).toBe(400);
		expect(res.message).toContain('邮箱不属于');
	});

	it('未登录访问 /api/folder/list：HTTP 200 + code=401', async () => {
		const res = await api('/api/folder/list');
		const body = await res.json();

		expect(res.status).toBe(200); // 错误也是 HTTP 200 + body.code
		expect(body.code).toBe(401);
	});

	it('增 → 列表（total=0）→ 改名 → 删除后列表为空', async () => {
		const added = await post('/api/folder/add', token, { accountId: 1, name: '  工作  ' });
		expect(added.code).toBe(200);
		expect(added.data.name).toBe('工作');
		expect(typeof added.data.folderId).toBe('number');
		const folderId = added.data.folderId;

		let list = await get('/api/folder/list', token);
		expect(list.code).toBe(200);
		expect(list.data).toEqual([{ folderId, name: '工作', accountId: 1, sort: 0, total: 0 }]);

		const renamed = await put('/api/folder/rename', token, { folderId, name: 'Work' });
		expect(renamed.code).toBe(200);
		expect(renamed.data).toEqual({ folderId, name: 'Work' });

		list = await get('/api/folder/list', token);
		expect(list.data.map(item => item.name)).toEqual(['Work']);

		const deleted = await del(`/api/folder/delete?folderId=${folderId}`, token);
		expect(deleted.code).toBe(200);
		expect(deleted.data).toEqual({});

		list = await get('/api/folder/list', token);
		expect(list.data).toHaveLength(0);
	});

	it('名称长度超过 40 字：截断而不是报错', async () => {
		const added = await post('/api/folder/add', token, { accountId: 1, name: 'x'.repeat(50) });
		expect(added.code).toBe(200);
		expect(added.data.name).toHaveLength(40);
	});

	it('空名 / 重名：folderNameEmpty 与 folderNameExists', async () => {
		const empty = await post('/api/folder/add', token, { accountId: 1, name: '   ' }, ZH_JSON_HEADERS);
		expect(empty.code).toBe(400);
		expect(empty.message).toBe(FOLDER_NAME_EMPTY_ZH);

		const first = await post('/api/folder/add', token, { accountId: 1, name: 'Work' });
		expect(first.code).toBe(200);

		const dup = await post('/api/folder/add', token, { accountId: 1, name: 'Work' }, ZH_JSON_HEADERS);
		expect(dup.code).toBe(400);
		expect(dup.message).toBe(FOLDER_NAME_EXISTS_ZH);

		// 改名撞名同样拦
		const second = await post('/api/folder/add', token, { accountId: 1, name: 'Life' });
		expect(second.code).toBe(200);
		const renameDup = await put(
			'/api/folder/rename',
			token,
			{ folderId: second.data.folderId, name: ' Work ' },
			ZH_JSON_HEADERS
		);
		expect(renameDup.code).toBe(400);
		expect(renameDup.message).toBe(FOLDER_NAME_EXISTS_ZH);

		// 改成自己原来的名字不算重名
		const renameSelf = await put('/api/folder/rename', token, { folderId: second.data.folderId, name: 'Life' });
		expect(renameSelf.code).toBe(200);
		// 不存在的 folderId：folderNotExist
		const renameGone = await put('/api/folder/rename', token, { folderId: 999999, name: 'X' }, ZH_JSON_HEADERS);
		expect(renameGone.code).toBe(400);
		expect(renameGone.message).toBe(FOLDER_NOT_EXIST_ZH);
	});

	it('每人上限 20 个：第 21 个 folderLimit', async () => {
		for (let i = 0; i < 20; i++) {
			const created = await post('/api/folder/add', token, { accountId: 1, name: `f-${i}` });
			expect(created.code).toBe(200);
		}

		const over = await post('/api/folder/add', token, { accountId: 1, name: 'f-over' }, ZH_JSON_HEADERS);
		expect(over.code).toBe(400);
		expect(over.message).toBe(FOLDER_LIMIT_ZH);

		const list = await get('/api/folder/list', token);
		expect(list.data).toHaveLength(20);
	});

	it('移动 2 封邮件：folderId 视图只返回这 2 封，total 与 folder/list 计数正确', async () => {
		const keep = await seedEmail({ subject: 'keep' });
		const first = await seedEmail({ subject: 'first' });
		const second = await seedEmail({ subject: 'second' });

		const created = await post('/api/folder/add', token, { accountId: 1, name: 'Work' });
		const folderId = created.data.folderId;

		const moved = await put('/api/email/move', token, { emailIds: [first, second, 999999], folderId });
		expect(moved.code).toBe(200);
		expect(moved.data.moved).toBe(2); // 不存在的那条不计入

		const inFolder = await get(`/api/email/list?folderId=${folderId}&size=10`, token);
		expect(inFolder.code).toBe(200);
		expect(inFolder.data.list.map(item => item.emailId).sort()).toEqual([first, second].sort());
		expect(inFolder.data.total).toBe(2);
		expect(inFolder.data.list.every(item => item.folderId === folderId)).toBe(true);

		const list = await get('/api/folder/list', token);
		expect(list.data.find(item => item.folderId === folderId).total).toBe(2);

		// 忽略 type / accountId：发件也进同一文件夹视图
		const sentEmail = await seedEmail({ subject: 'sent', type: 1, status: 1 });
		await put('/api/email/move', token, { emailIds: [sentEmail], folderId });
		const both = await get(`/api/email/list?folderId=${folderId}&type=0&accountId=1&size=10`, token);
		expect(both.data.total).toBe(3);
		expect(both.data.list.map(item => item.emailId)).toContain(sentEmail);

		// 不传 folderId：默认列表行为不变（收件箱里仍有 3 封收件）
		const inbox = await get('/api/email/list?type=0&accountId=1&size=10', token);
		expect(inbox.code).toBe(200);
		expect(inbox.data.list.map(item => item.emailId).sort()).toEqual([keep, first, second].sort());

		// folderId=0 把邮件移出文件夹
		const out = await put('/api/email/move', token, { emailIds: [first], folderId: 0 });
		expect(out.code).toBe(200);
		expect(out.data.moved).toBe(1);
		const afterOut = await get(`/api/email/list?folderId=${folderId}&size=10`, token);
		expect(afterOut.data.total).toBe(2);
		expect((await get('/api/folder/list', token)).data.find(item => item.folderId === folderId).total).toBe(2);
	});

	it('删除文件夹：邮件 folder_id 回到 0，重新出现在默认列表里', async () => {
		const first = await seedEmail({ subject: 'first' });
		const second = await seedEmail({ subject: 'second' });

		const created = await post('/api/folder/add', token, { accountId: 1, name: 'Work' });
		const folderId = created.data.folderId;
		await put('/api/email/move', token, { emailIds: [first, second], folderId });

		const deleted = await del(`/api/folder/delete?folderId=${folderId}`, token);
		expect(deleted.code).toBe(200);

		const rows = await env.db
			.prepare('SELECT email_id, folder_id FROM email WHERE email_id IN (?, ?)')
			.bind(first, second)
			.all();
		expect(rows.results).toHaveLength(2);
		expect(rows.results.every(row => row.folder_id === 0)).toBe(true);

		// 文件夹已不存在 → folderId 视图全部为空
		const gone = await get(`/api/email/list?folderId=${folderId}&size=10`, token);
		expect(gone.code).toBe(200);
		expect(gone.data.list).toHaveLength(0);

		// 默认列表里两封都在（邮件本身没被删）
		const inbox = await get('/api/email/list?type=0&accountId=1&size=10', token);
		expect(inbox.data.list.map(item => item.emailId).sort()).toEqual([first, second].sort());
		expect((await get('/api/folder/list', token)).data).toHaveLength(0);
	});

	it('越权：他人文件夹的改名/删除/移入都是 folderNotExist，且数据不动', async () => {
		const foreignId = await insertForeignFolder();
		const mine = await seedEmail({ subject: 'mine' });

		const renamed = await put('/api/folder/rename', token, { folderId: foreignId, name: 'hack' }, ZH_JSON_HEADERS);
		expect(renamed.code).toBe(400);
		expect(renamed.message).toBe(FOLDER_NOT_EXIST_ZH);

		const deleted = await del(`/api/folder/delete?folderId=${foreignId}`, token, ZH_HEADERS);
		expect(deleted.code).toBe(400);
		expect(deleted.message).toBe(FOLDER_NOT_EXIST_ZH);

		const moved = await put('/api/email/move', token, { emailIds: [mine], folderId: foreignId }, ZH_JSON_HEADERS);
		expect(moved.code).toBe(400);
		expect(moved.message).toBe(FOLDER_NOT_EXIST_ZH);

		// 移动到不存在的 folderId 同样是 folderNotExist
		const toGone = await put('/api/email/move', token, { emailIds: [mine], folderId: 123456 }, ZH_JSON_HEADERS);
		expect(toGone.code).toBe(400);
		expect(toGone.message).toBe(FOLDER_NOT_EXIST_ZH);

		const folderRow = await env.db
			.prepare('SELECT name FROM folder WHERE folder_id = ?')
			.bind(foreignId)
			.first();
		expect(folderRow.name).toBe('foreign');

		const emailRow = await env.db
			.prepare('SELECT folder_id FROM email WHERE email_id = ?')
			.bind(mine)
			.first();
		expect(emailRow.folder_id).toBe(0);

		// 他人的文件夹不出现在自己的列表里
		const list = await get('/api/folder/list', token);
		expect(list.data).toHaveLength(0);
	});

	it('计数只认本人未删除的邮件，他人的邮件不会被移动', async () => {
		const created = await post('/api/folder/add', token, { accountId: 1, name: 'Work' });
		const folderId = created.data.folderId;

		const mine = await seedEmail({ subject: 'mine' });
		const softDeleted = await seedEmail({ subject: 'soft-deleted' });
		await put('/api/email/move', token, { emailIds: [mine, softDeleted], folderId });

		// 软删其中一封：total 与 folderId 视图都不再包含它
		await env.db.prepare('UPDATE email SET is_del = 1 WHERE email_id = ?').bind(softDeleted).run();

		const list = await get('/api/folder/list', token);
		expect(list.data.find(item => item.folderId === folderId).total).toBe(1);

		const inFolder = await get(`/api/email/list?folderId=${folderId}&size=10`, token);
		expect(inFolder.data.total).toBe(1);
		expect(inFolder.data.list.map(item => item.emailId)).toEqual([mine]);

		// 他人的邮件不会被移动
		const foreignEmail = await seedEmail({ subject: 'foreign', userId: 99 });
		const moved = await put('/api/email/move', token, { emailIds: [foreignEmail], folderId });
		expect(moved.code).toBe(200);
		expect(moved.data.moved).toBe(0);

		const row = await env.db
			.prepare('SELECT folder_id FROM email WHERE email_id = ?')
			.bind(foreignEmail)
			.first();
		expect(row.folder_id).toBe(0);
	});

	it('IMAP 桥：mailboxes 出现 2:<folderId>，messages/uidState 支持该作用域', async () => {
		const folderCreated = await post('/api/folder/add', token, { accountId: 1, name: 'Archive' });
		const folderId = folderCreated.data.folderId;

		const receive = await seedEmail({ subject: 'archive-in' });
		const send = await seedEmail({ subject: 'archive-out', type: 1, status: 1 });
		const draft = await seedEmail({ subject: 'archive-draft', draft: 1 });
		await seedEmail({ subject: 'not-in-folder' });
		await put('/api/email/move', token, { emailIds: [receive, send, draft], folderId });

		const mailboxes = await get('/api/bridge/mailboxes', token);
		expect(mailboxes.code).toBe(200);
		const box = mailboxes.data.find(item => item.id === `2:${folderId}`);
		// 文件夹挂在邮箱下，IMAP 显示名是「地址/文件夹名」，避免多邮箱同名冲突
		expect(box).toMatchObject({ id: `2:${folderId}`, name: expect.stringMatching(/Archive$/), type: 2, folderId });
		// 原有目录不受影响
		expect(mailboxes.data.map(item => item.id)).toEqual(expect.arrayContaining(['0:all', '1:all']));

		const messages = await get(`/api/bridge/messages?mailbox=2:${folderId}`, token);
		expect(messages.code).toBe(200);
		// 草稿不进目录；收发都进同一个文件夹目录
		expect(messages.data.map(item => item.uid).sort((a, b) => a - b)).toEqual([receive, send].sort((a, b) => a - b));
		expect(messages.data.map(item => item.subject).sort()).toEqual(['archive-in', 'archive-out']);
		// 字段形状与 0:/1: 完全一致
		expect(Object.keys(messages.data[0]).sort()).toEqual(
			['cc', 'flags', 'from', 'internalDate', 'messageId', 'size', 'subject', 'to', 'uid']
		);

		const state = await get(`/api/bridge/uidState?mailbox=2:${folderId}`, token);
		expect(state.code).toBe(200);
		expect(state.data.messages).toBe(2);
		expect(state.data.uidNext).toBe(Math.max(receive, send) + 1);

		// 空目录 / 他人的目录：200 + 空数组，不报错
		const empty = await get(`/api/bridge/messages?mailbox=2:${await insertForeignFolder()}`, token);
		expect(empty.code).toBe(200);
		expect(empty.data).toHaveLength(0);

		// 2:all 与 2:0 不是合法目录
		expect((await get('/api/bridge/messages?mailbox=2:all', token)).code).toBe(400);
		expect((await get('/api/bridge/messages?mailbox=2:0', token)).code).toBe(400);
	});

	it('bridge/messages?mailbox=2:x 的 sinceUid 增量语义保持', async () => {
		const created = await post('/api/folder/add', token, { accountId: 1, name: 'Archive' });
		const folderId = created.data.folderId;
		const first = await seedEmail({ subject: 'one' });
		const second = await seedEmail({ subject: 'two' });
		await put('/api/email/move', token, { emailIds: [first, second], folderId });

		const all = await get(`/api/bridge/messages?mailbox=2:${folderId}`, token);
		expect(all.data.map(item => item.uid)).toEqual([first, second]);

		const delta = await get(`/api/bridge/messages?mailbox=2:${folderId}&sinceUid=${first}`, token);
		expect(delta.data.map(item => item.uid)).toEqual([second]);
	});
});
