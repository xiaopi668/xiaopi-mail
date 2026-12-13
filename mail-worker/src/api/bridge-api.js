import app from '../hono/hono';
import result from '../model/result';
import userContext from '../security/user-context';
import bridgeService from '../service/bridge-service';
import bridgeAppendService from '../service/bridge-append-service';
import loginService from '../service/login-service';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';

// 协议桥登录：允许用「名下任意在册地址」当用户名，密码仍是账号密码。
// 与网页登录 /api/login 的区别只有两点：地址可以不是登录邮箱、跳过 Turnstile
// （客户端没法过人机验证）。配置了 c.env.bridge_secret 时要求带 X-Bridge-Secret，
// 避免这个入口被用来绕过网页侧的验证码。
app.post('/bridge/login', async (c) => {
	const secret = c.env.bridge_secret;
	if (secret && c.req.header('X-Bridge-Secret') !== secret) {
		throw new BizError(t('unauthorized'), 401);
	}

	const token = await loginService.login(c, await c.req.json(), false, { addressMode: true });
	return c.json(result.ok({ token }));
});

// 协议桥（mail-relay）读取面：全部走普通登录态鉴权，只返回本人数据。
app.get('/bridge/mailboxes', async (c) => {
	const list = await bridgeService.mailboxes(c, userContext.getUserId(c));
	return c.json(result.ok(list));
});

app.get('/bridge/uidState', async (c) => {
	const state = await bridgeService.uidState(c, userContext.getUserId(c), c.req.query());
	return c.json(result.ok(state));
});

app.get('/bridge/messages', async (c) => {
	const list = await bridgeService.messages(c, userContext.getUserId(c), c.req.query());
	return c.json(result.ok(list));
});

// IMAP APPEND：原始 RFC822 → 落库（可带 \Draft 标记）
app.post('/bridge/append', async (c) => {
	const res = await bridgeAppendService.append(c, userContext.getUserId(c), await c.req.json());
	return c.json(result.ok(res));
});

app.put('/bridge/flags', async (c) => {
	const res = await bridgeService.setFlags(c, userContext.getUserId(c), await c.req.json());
	return c.json(result.ok(res));
});
