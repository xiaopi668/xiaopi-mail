import app from '../hono/hono';
import result from '../model/result';
import userContext from '../security/user-context';
import folderService from '../service/folder-service';

// 自定义文件夹：需要登录态（security.js 全局中间件），只能操作自己的文件夹。
app.get('/folder/list', async (c) => {
	const data = await folderService.list(c, userContext.getUserId(c), c.req.query('accountId'));
	return c.json(result.ok(data));
});

app.post('/folder/add', async (c) => {
	const data = await folderService.add(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.put('/folder/rename', async (c) => {
	const data = await folderService.rename(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.delete('/folder/delete', async (c) => {
	await folderService.delete(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok({}));
});
