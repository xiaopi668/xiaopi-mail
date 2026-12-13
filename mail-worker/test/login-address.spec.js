import { SELF, env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

const ADMIN = 'admin@example.com';
const SUB = 'sales@example.com';
const PASSWORD = 'test-password-123';

function api(path, init) {
	return SELF.fetch(`https://mail.test${path}`, init);
}

async function login(payload, headers = {}, path = '/api/login') {
	const res = await api(path, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...headers },
		body: JSON.stringify(payload)
	});
	return res.json();
}

function bridgeLogin(payload, headers = {}) {
	return login(payload, headers, '/api/bridge/login');
}

async function boot() {
	await api('/api/setting/websiteConfig');
	await env.db
		.prepare(
			`INSERT INTO account (account_id, email, name, user_id, is_del) VALUES (2, ?, 'sales', 1, 0)
			 ON CONFLICT(account_id) DO UPDATE SET email = excluded.email, is_del = 0`
		)
		.bind(SUB)
		.run();
}

describe('登录身份：网页只认登录邮箱，协议桥认名下地址', () => {
	beforeEach(boot);

	it('登录邮箱 + 密码：正常登录', async () => {
		const body = await login({ email: ADMIN, password: PASSWORD });
		expect(body.code).toBe(200);
		const me = await api('/api/my/loginUserInfo', {
			headers: { Authorization: body.data.token }
		});
		expect((await me.json()).data.email).toBe(ADMIN);
	});

	it('子邮箱 + 网页密码：拒绝（不能拿子地址登进主账号）', async () => {
		const body = await login({ email: SUB, password: PASSWORD }, { 'Accept-Language': 'zh-CN' });
		expect(body.code).not.toBe(200);
		expect(body.message).toContain('不存在');
	});

	it('子邮箱 + 密码错误：同样拒绝', async () => {
		const body = await login({ email: SUB, password: 'wrong-password' });
		expect(body.code).not.toBe(200);
	});

	it('子邮箱 + 应用密码：允许（SMTP/IMAP 客户端用地址当用户名）', async () => {
		const token = (await login({ email: ADMIN, password: PASSWORD })).data.token;
		const created = await api('/api/my/appPassword', {
			method: 'POST',
			headers: { Authorization: token, 'Content-Type': 'application/json' },
			body: JSON.stringify({ name: 'imap' })
		});
		const { password } = (await created.json()).data;

		const body = await login({ email: SUB, appPassword: password });
		expect(body.code).toBe(200);
		const me = await api('/api/my/loginUserInfo', {
			headers: { Authorization: body.data.token }
		});
		expect((await me.json()).data.email).toBe(ADMIN);
	});

	it('协议桥登录：子邮箱 + 主邮箱密码 → 允许', async () => {
		const body = await bridgeLogin({ email: SUB, password: PASSWORD });
		expect(body.code).toBe(200);
		expect(typeof body.data.token).toBe('string');

		const me = await api('/api/my/loginUserInfo', {
			headers: { Authorization: body.data.token }
		});
		// 身份仍是主账号
		expect((await me.json()).data.email).toBe(ADMIN);
	});

	it('协议桥登录：主邮箱 + 密码 → 允许', async () => {
		const body = await bridgeLogin({ email: ADMIN, password: PASSWORD });
		expect(body.code).toBe(200);
	});

	it('协议桥登录：子邮箱 + 错误密码 → 拒绝', async () => {
		const body = await bridgeLogin({ email: SUB, password: 'wrong-password' }, { 'Accept-Language': 'zh-CN' });
		// IncorrectPwd 沿用项目既有错误码（BizError 默认 501），只断言"没给 token"
		expect(body.code).not.toBe(200);
		expect(body.data?.token).toBeUndefined();
	});

	it('已注销的子邮箱 + 应用密码：拒绝', async () => {
		const token = (await login({ email: ADMIN, password: PASSWORD })).data.token;
		const created = await api('/api/my/appPassword', {
			method: 'POST',
			headers: { Authorization: token, 'Content-Type': 'application/json' },
			body: JSON.stringify({ name: 'imap' })
		});
		const { password } = (await created.json()).data;

		await env.db.prepare('UPDATE account SET is_del = 1 WHERE email = ?').bind(SUB).run();

		const body = await login({ email: SUB, appPassword: password });
		expect(body.code).not.toBe(200);
	});
});
