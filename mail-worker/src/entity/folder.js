import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// 自定义文件夹：每个用户最多 20 个，只能被本人读写。
// sort 目前由前端排序使用，默认 0 → 列表按 folder_id 先后稳定输出。
export const folder = sqliteTable('folder', {
	folderId: integer('folder_id').primaryKey({ autoIncrement: true }),
	userId: integer('user_id').notNull(),
	name: text('name').notNull().default(''),
	sort: integer('sort').notNull().default(0),
	createTime: text('create_time').default(sql`CURRENT_TIMESTAMP`).notNull()
});

export default folder;
