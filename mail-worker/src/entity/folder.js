import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// 自定义文件夹：**挂在单个邮箱（account）下**，不是挂在整个账号上。
// 一个用户可能有多个邮箱，账单/项目这类归档必须跟着具体地址走，
// 否则「收件箱 A 里的账单」和「收件箱 B 里的账单」会挤进同一个桶。
export const folder = sqliteTable('folder', {
	folderId: integer('folder_id').primaryKey({ autoIncrement: true }),
	userId: integer('user_id').notNull(),
	accountId: integer('account_id').notNull().default(0),
	name: text('name').notNull().default(''),
	sort: integer('sort').notNull().default(0),
	createTime: text('create_time').default(sql`CURRENT_TIMESTAMP`).notNull()
});

export default folder;
