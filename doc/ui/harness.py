#!/usr/bin/env python3
"""界面截图脚手架：serve dist + 桩接口 + 可选点击，用于 UI 验收。

用法：
  python3 doc/ui/harness.py --port 8942 --stage /inbox [--click .email-row]
  # 另一个终端：
  chrome --headless=new --window-size=1440,900 --virtual-time-budget=10000 \
         --screenshot=out.png http://127.0.0.1:8942/__shot

  --stage  登录后要落的路径（默认 /inbox）
  --click  页面加载后自动点击的 CSS 选择器（用于进详情页 / 开弹窗）
           多个选择器用 `|` 隔开，按顺序点：--click ".folder-add|.head-opt .add"

只读 dist 与内存桩数据，不连真实后端，也不改仓库文件。
"""
import argparse
import json
import os
from urllib.parse import parse_qs, urlparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.abspath("mail-worker/dist")

ACCOUNT = {"accountId": 1, "email": "admin@xiaopi.ink", "name": "admin",
           "status": 0, "allReceive": 1, "sort": 0,
           "latestEmailTime": "2026-12-12 11:20:00", "isDel": 0, "userId": 1}

ACCOUNTS = [ACCOUNT] + [
    {"accountId": i, "email": addr, "name": addr.split("@")[0], "status": 0,
     "allReceive": 0, "sort": i, "latestEmailTime": "2026-12-12 10:00:00",
     "isDel": 0, "userId": 1}
    for i, addr in ((2, "noreply@xiaopi.ink"), (3, "me@xiaopi.ink"), (4, "test@xiaopi.ink"))
]

USER = {"userId": 1, "email": "admin@xiaopi.ink", "name": "admin", "type": 1,
        "sendCount": 0, "account": ACCOUNT, "permKeys": ["*"], "status": 0,
        "createTime": "2026-01-01 00:00:00"}

BODY = """<p>子邮箱身份登录时，INBOX 只返回该子邮箱的邮件，且不再列出其它地址。</p>
<p>合并视图（登录邮箱身份）会把名下所有在册邮箱的收件按 uid 升序合并，已注销邮箱自动排除。</p>
<blockquote>APPEND 落库的草稿 (draft=1) 不进 INBOX / Sent，也不计入 uidState.messages。</blockquote>
<p>—— xiaopi-mail / doc/BRIDGE.md §2.2</p>"""

MAILS = [
    {"emailId": 105, "accountId": 1, "type": 0, "status": 0, "unread": 1, "isStar": 1,
     "sendEmail": "noreply@github.com", "name": "GitHub", "toEmail": "admin@xiaopi.ink",
     "toName": "admin", "cc": "[]", "recipient": json.dumps([{"name": "admin", "address": "admin@xiaopi.ink"}]),
     "subject": "[xiaopi-mail] IMAP INBOX 作用域已合入",
     "listText": "合并收件箱现在会排除已注销邮箱的存量邮件，子邮箱登录只显示自己…",
     "text": "", "content": BODY, "code": "",
     "messageId": "<imap-scope@github.com>", "senderEmail": "",
     "createTime": "2026-12-12 11:12:00", "attList": []},
    {"emailId": 104, "accountId": 1, "type": 0, "status": 0, "unread": 1, "isStar": 0,
     "sendEmail": "team@cloudflare.com", "name": "Cloudflare", "toEmail": "admin@xiaopi.ink",
     "toName": "admin", "cc": "[]", "recipient": "[]",
     "subject": "Workers 本月用量报告", "listText": "你的 Workers 请求数已使用 42%…",
     "text": "", "content": "<p>Workers 请求 42%，D1 行读 1.2M。</p>", "code": "482913",
     "messageId": "<usage@cloudflare.com>", "senderEmail": "",
     "createTime": "2026-12-12 09:40:00", "attList": []},
    {"emailId": 103, "accountId": 1, "type": 0, "status": 0, "unread": 0, "isStar": 0,
     "sendEmail": "no-reply@xiaopi.ink", "name": "Cloud Mail", "toEmail": "admin@xiaopi.ink",
     "toName": "admin", "cc": "[]", "recipient": "[]",
     "subject": "登录验证码", "listText": "你的验证码是 731942，5 分钟内有效。",
     "text": "", "content": "<p>验证码 731942。</p>", "code": "731942",
     "messageId": "<code@xiaopi.ink>", "senderEmail": "",
     "createTime": "2026-12-11 22:03:00", "attList": []},
    {"emailId": 102, "accountId": 1, "type": 0, "status": 0, "unread": 0, "isStar": 0,
     "sendEmail": "alerts@vercel.com", "name": "Vercel", "toEmail": "admin@xiaopi.ink",
     "toName": "admin", "cc": "[]", "recipient": "[]",
     "subject": "Deployment ready: mail-vue", "listText": "Production deployment finished in 42s.",
     "text": "", "content": "<p>Deployment ready.</p>", "code": "",
     "messageId": "<deploy@vercel.com>", "senderEmail": "",
     "createTime": "2026-12-11 18:26:00", "attList": []},
    {"emailId": 101, "accountId": 1, "type": 0, "status": 0, "unread": 0, "isStar": 0,
     "sendEmail": "hi@stripe.com", "name": "Stripe", "toEmail": "admin@xiaopi.ink",
     "toName": "admin", "cc": "[]", "recipient": "[]",
     "subject": "Your invoice is available", "listText": "Invoice #INV-2026-1208 for $12.00…",
     "text": "", "content": "<p>Invoice ready.</p>", "code": "",
     "messageId": "<inv@stripe.com>", "senderEmail": "",
     "createTime": "2026-12-10 15:02:00", "attList": []},
]

FOLDERS = [
    {"folderId": 1, "name": "账单", "accountId": 1, "sort": 0, "total": 2},
    {"folderId": 2, "name": "项目 A", "accountId": 1, "sort": 0, "total": 1},
]

SETTINGS = {"register": 1, "title": "Cloud Mail", "manyEmail": 1, "addEmail": 1,
            "autoRefresh": 2, "addEmailVerify": 1, "registerVerify": 1, "loginVerify": 1,
            "send": 0, "r2Domain": "", "siteKey": "", "background": "", "loginOpacity": 0.88,
            "domainList": ["@xiaopi.ink"], "regKey": 2, "regVerifyOpen": False,
            "addVerifyOpen": False, "loginVerifyOpen": False, "notice": 0, "loginDomain": 0,
            "projectLink": True, "minEmailPrefix": 4}

# /setting/query 是系统设置页整页数据源，字段比 websiteConfig 多
SETTING_QUERY = dict(SETTINGS, **{
    "register": 0, "loginDomain": 1, "regKey": 1, "addEmail": 0, "manyEmail": 0,
    "syncDelete": 1, "receive": 0, "send": 1, "noRecipient": 0, "autoRefresh": 2,
    "loginOpacity": 0.90, "hasCfEmail": False, "autoCleanDays": 0,
    "tgBotStatus": 1, "forwardStatus": 1, "webhookStatus": 1,
    "storageType": 0, "ruleType": 0, "aiCode": "", "js": "",
    "s3AccessKey": "", "s3SecretKey": "", "secretKey": "", "tgBotToken": "",
    "addVerifyCount": 3, "regVerifyCount": 3, "loginVerifyCount": 3,
    "registerVerify": 1, "addEmailVerify": 1, "loginVerify": 1,
})


USERS = [
    {"userId": 1, "email": "admin@xiaopi.ink", "type": 0, "status": 0, "isDel": 0,
     "receiveEmailCount": 1284, "delReceiveEmailCount": 24,
     "sendEmailCount": 392, "delSendEmailCount": 4, "accountCount": 4, "delAccountCount": 0,
     "createTime": "2026-01-01 09:00:00"},
    {"userId": 2, "email": "xiaopi@xiaopi.ink", "type": 1, "status": 0, "isDel": 0,
     "receiveEmailCount": 96, "delReceiveEmailCount": 0,
     "sendEmailCount": 41, "delSendEmailCount": 0, "accountCount": 2, "delAccountCount": 0,
     "createTime": "2026-03-14 20:12:00"},
    {"userId": 3, "email": "lab@xiaopi.ink", "type": 2, "status": 1, "isDel": 0,
     "receiveEmailCount": 12, "delReceiveEmailCount": 3,
     "sendEmailCount": 3, "delSendEmailCount": 0, "accountCount": 1, "delAccountCount": 0,
     "createTime": "2026-06-02 11:35:00"},
    {"userId": 4, "email": "gone@xiaopi.ink", "type": 2, "status": 0, "isDel": 1,
     "receiveEmailCount": 0, "delReceiveEmailCount": 0,
     "sendEmailCount": 0, "delSendEmailCount": 0, "accountCount": 0, "delAccountCount": 0,
     "createTime": "2026-09-19 08:05:00"},
]

ROLES = [
    {"roleId": 1, "name": "默认", "sort": 0, "description": "注册用户默认身份，只有收发邮件权限", "type": 0},
    {"roleId": 2, "name": "运维", "sort": 10, "description": "可查看全部邮件与用户，不可改系统设置", "type": 1},
    {"roleId": 3, "name": "管理员", "sort": 99, "description": "全部权限", "type": 1},
]


def ok(data):
    return {"code": 200, "message": "success", "data": data}

ANALYSIS = {
    "numberCount": {"receiveTotal": 1284, "sendTotal": 392, "accountTotal": 6, "userTotal": 3,
                    "normalReceiveTotal": 1260, "normalSendTotal": 388,
                    "normalAccountTotal": 5, "normalUserTotal": 2,
                    "delReceiveTotal": 24, "delSendTotal": 4,
                    "delAccountTotal": 1, "delUserTotal": 1},
    "receiveRatio": {"nameRatio": [{"name": "GitHub", "total": 42}, {"name": "Cloudflare", "total": 27},
                                   {"name": "Vercel", "total": 18}, {"name": "Stripe", "total": 13}]},
    "userDayCount": [{"date": "2026-12-07", "total": 1}, {"date": "2026-12-08", "total": 2},
                     {"date": "2026-12-09", "total": 2}, {"date": "2026-12-10", "total": 3},
                     {"date": "2026-12-11", "total": 3}, {"date": "2026-12-12", "total": 3}],
    "emailDayCount": {
        "receiveDayCount": [{"date": "2026-12-07", "total": 120}, {"date": "2026-12-08", "total": 180},
                            {"date": "2026-12-09", "total": 96}, {"date": "2026-12-10", "total": 210},
                            {"date": "2026-12-11", "total": 164}, {"date": "2026-12-12", "total": 148}],
        "sendDayCount": [{"date": "2026-12-07", "total": 40}, {"date": "2026-12-08", "total": 66},
                         {"date": "2026-12-09", "total": 31}, {"date": "2026-12-10", "total": 88},
                         {"date": "2026-12-11", "total": 54}, {"date": "2026-12-12", "total": 47}],
    },
    "daySendTotal": 326,
}


CLICK_SCRIPT = """<script>
(function () {
  var steps = (sessionStorage.getItem('shotClick') || '').split('|').filter(Boolean);
  var probe = sessionStorage.getItem('shotProbe');
  if (!steps.length && !probe) return;
  var start = location.pathname;
  var step = 0, misses = 0;

  function runProbe() {
    if (!probe) return;
    var out = '';
    try { out = String(eval(probe)); } catch (e) { out = 'PROBE ERROR: ' + e; }
    var pre = document.createElement('pre');
    pre.id = 'probeout';
    pre.textContent = out;
    document.body.appendChild(pre);
    document.title = 'probe-done';
  }

  var how = sessionStorage.getItem('shotEvent') || 'click';
  function clickOnce() {
    var el = document.querySelector(steps[step]);
    if (!el) return false;
    if (how === 'contextmenu') {
      el.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, view: window,
        clientX: 600, clientY: 200, button: 2}));
    } else if (how === 'hover') {
      // mouseenter/pointerenter 不冒泡：沿祖先链一路派发，命中真正的 trigger 节点
      var node = el;
      for (var k = 0; node && k < 4; k++, node = node.parentElement) {
        node.dispatchEvent(new PointerEvent('pointerenter', {bubbles: false}));
        node.dispatchEvent(new PointerEvent('pointerover', {bubbles: true}));
        node.dispatchEvent(new MouseEvent('mouseenter', {bubbles: false}));
        node.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
      }
    } else {
      el.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
      el.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
      el.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, view: window}));
    }
    misses = 0;
    step++;
    return true;
  }

  // 步骤按 `|` 分隔依次点击（抽屉 → 抽屉里的按钮 → 弹窗），每步最多等 3 个 tick，
  // 点不到就跳过，避免某个选择器写错时把后面全堵住
  var timer = setInterval(function () {
    if (step >= steps.length) {
      clearInterval(timer);
      setTimeout(runProbe, 1200);
      return;
    }
    if (location.pathname !== start) {
      clearInterval(timer);
      setTimeout(runProbe, 900);
      return;
    }
    if (!clickOnce() && ++misses >= 3) {
      misses = 0;
      step++;
    }
  }, 900);
})();
</script>"""


class Handler(SimpleHTTPRequestHandler):
    stage = "/inbox"
    click = ""
    probe = ""
    event = "click"
    account_panel = False
    site_bg = False

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def _send(self, payload, ctype="application/json"):
        body = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]

        if path == "/__shot":
            html = ("<!doctype html><meta charset=utf-8><script>"
                    "localStorage.setItem('token','stub-token');"
                    "localStorage.setItem('ui', JSON.stringify({accountShow:%s}));"
                    "sessionStorage.setItem('shotClick', %r);"
                    "sessionStorage.setItem('shotProbe', %r);"
                    "sessionStorage.setItem('shotEvent', %r);"
                    "location.replace(%r);</script>") % ("true" if self.account_panel else "false", self.click, self.probe, self.event, self.stage)
            return self._send(html.encode(), "text/html; charset=utf-8")

        if path.startswith("/api/my/loginUserInfo"):
            return self._send(ok(USER))
        if path.startswith("/api/account/list"):
            return self._send(ok(ACCOUNTS))
        if path.startswith("/api/folder/list"):
            query = parse_qs(urlparse(self.path).query)
            account_id = int((query.get("accountId") or ["1"])[0] or 0)
            return self._send(ok([f for f in FOLDERS if f["accountId"] == account_id]))
        if path.startswith("/api/email/list"):
            query = parse_qs(urlparse(self.path).query)
            folder_id = int((query.get("folderId") or ["0"])[0] or 0)
            mails = MAILS
            if folder_id > 0:
                # 桩数据：folderId=1 命中前两封，其余文件夹给一封
                mails = MAILS[:2] if folder_id == 1 else MAILS[2:3]
            return self._send(ok({"list": mails, "total": len(mails), "latestEmail": mails[0]}))
        if path.startswith("/api/email/attList"):
            return self._send(ok([]))
        if path.startswith("/api/email/latest"):
            return self._send(ok([]))
        if path.startswith("/api/setting/websiteConfig"):
            data = dict(SETTINGS)
            # 左侧邮箱列表面板只在 manyEmail === 0 时展开
            if self.account_panel:
                data["manyEmail"] = 0
            if self.site_bg:
                data["background"] = "mail.png"
            return self._send(ok(data))
        if path.startswith("/api/setting/query"):
            data = dict(SETTING_QUERY)
            if self.site_bg:
                data["background"] = "mail.png"
            return self._send(ok(data))
        if path.startswith("/api/analysis/echarts"):
            return self._send(ok(ANALYSIS))
        if path.startswith("/api/user/list"):
            return self._send(ok({"list": USERS, "total": len(USERS)}))
        if path.startswith("/api/role/list"):
            return self._send(ok(ROLES))
        if path.startswith("/api/"):
            return self._send(ok([]))

        target = os.path.join(ROOT, path.lstrip("/"))
        if path != "/" and not os.path.isfile(target):
            path = "/index.html"
            target = os.path.join(ROOT, "index.html")

        with open(target, "rb") as f:
            data = f.read()

        if target.endswith("index.html"):
            data = data.replace(b"</body>", CLICK_SCRIPT.encode() + b"</body>")

        ctype = "text/html; charset=utf-8"
        if target.endswith(".js") or target.endswith(".mjs"):
            ctype = "application/javascript"
        elif target.endswith(".css"):
            ctype = "text/css"
        elif target.endswith(".svg"):
            ctype = "image/svg+xml"
        elif target.endswith(".png"):
            ctype = "image/png"
        elif target.endswith(".json") or target.endswith(".webmanifest"):
            ctype = "application/json"
        return self._send(data, ctype)

    def log_message(self, *a):
        pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8942)
    ap.add_argument("--stage", default="/inbox")
    ap.add_argument("--click", default="", help="CSS 选择器；多个用 | 分隔，按顺序点击")
    ap.add_argument("--account-panel", action="store_true", help="打开左侧邮箱列表面板")
    ap.add_argument("--site-bg", action="store_true", help="把网站背景设成 dist 里的 mail.png（验证背景链路）")
    ap.add_argument("--probe", default="", help="点击后执行的 JS 表达式，结果写进 #probeout")
    ap.add_argument("--event", default="click", choices=["click", "contextmenu", "hover"],
                    help="触发方式：普通点击 / 右键菜单 / 悬停")
    args = ap.parse_args()

    Handler.stage = args.stage
    Handler.click = args.click
    Handler.probe = args.probe
    Handler.event = args.event
    Handler.account_panel = args.account_panel
    Handler.site_bg = args.site_bg
    ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
