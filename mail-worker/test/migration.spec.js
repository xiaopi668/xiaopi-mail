import { SELF, env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { dbInit } from '../src/init/init.js';

async function tableNames() {
	const { results } = await env.db
		.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`)
		.all();
	return results.map((row) => row.name);
}

describe('schema 迁移的触发条件', () => {
	it('首次请求建出 folder 表（v3_9DB 生效）', async () => {
		await SELF.fetch('https://mail.test/api/setting/websiteConfig');
		expect(await tableNames()).toContain('folder');
	});

	it('缓存里带 schema 版本，且与代码一致', async () => {
		await SELF.fetch('https://mail.test/api/setting/websiteConfig');
		const cached = await env.kv.get('setting:', { type: 'json' });
		expect(cached.schema).toBe(dbInit.version);
	});

	it('缓存版本匹配但 schema 过期时，仍然会跑迁移', async () => {
		// 先正常建库并写入缓存
		await SELF.fetch('https://mail.test/api/setting/websiteConfig');
		const cached = await env.kv.get('setting:', { type: 'json' });

		// 模拟"线上那台"：设置缓存还在、库结构是旧的
		await env.db.prepare('DROP TABLE folder').run();
		await env.kv.put('setting:', JSON.stringify({ ...cached, schema: 1 }));

		expect(await tableNames()).not.toContain('folder');

		await SELF.fetch('https://mail.test/api/setting/websiteConfig');

		// 迁移被重新执行，表回来了
		expect(await tableNames()).toContain('folder');
		const refreshed = await env.kv.get('setting:', { type: 'json' });
		expect(refreshed.schema).toBe(dbInit.version);
	});

	it('dbInit.init 自身仍然幂等', async () => {
		await dbInit.init({ env });
		await dbInit.init({ env });
		const row = await env.db.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE name = 'folder'").first();
		expect(row.c).toBe(1);
	});
});
