<p align="center">
    <img src="doc/demo/logo.png" width="80px" />
    <h1 align="center">Xiaopi Mail</h1>
    <p align="center"><strong>基于 Cloudflare 的一站式邮箱服务平台</strong></p>
    <p align="center">
        <a href="https://www.cloudflare.com/" target="_blank">
            <img src="https://img.shields.io/badge/Cloudflare-F38020?labelColor=F38020&amp;color=F38020&amp;logo=cloudflare&amp;logoColor=white" alt="Cloudflare" />
        </a>
        <a href="https://github.com/xiaopi668/xiaopi-mail/tree/main?tab=MIT-1-ov-file" target="_blank">
            <img src="https://img.shields.io/badge/license-MIT-green" alt="license" />
        </a>
        <a href="https://github.com/maillab/cloud-mail" target="_blank">
            <img src="https://img.shields.io/badge/fork-of%20cloud--mail-blue" alt="fork" />
        </a>
    </p>
    <p align="center">简体中文 | <a href="README-en.md">English</a> | <a href="README-ja.md">日本語</a></p>
</p>

一个域名就能开一整套邮箱：Worker + D1 + KV + R2，没有服务器，按量计费。

本仓库是 [maillab/cloud-mail](https://github.com/maillab/cloud-mail) 的个人分叉。上游的网页邮箱功能全都在，在此之上补了三件事：**真正的邮件客户端能连上**、**自定义文件夹**、**一套深色界面**。逐条差异见 [doc/FORK.md](doc/FORK.md)。

## 这个分叉做了什么

三个方向，都有回归用例兜着——10 个 spec / 72 条用例，`vitest run` 一把过。

### 1. 邮件客户端能直连（上游只有网页端）

协议桥 `/api/bridge/*`，SMTP / IMAP / POP3 客户端可以直接收发：

| 入口 | 用途 |
|---|---|
| `POST /api/bridge/login` | 客户端登录：允许用名下任意地址当用户名，跳过 Turnstile |
| `GET /api/bridge/mailboxes` · `uidState` · `messages` | 目录、UID 状态、按 UID 增量取信 |
| `PUT /api/bridge/flags` · `POST /api/bridge/append` | 已读/星标回写、APPEND 落库（含附件与内嵌图） |

- **应用专用密码**：`/my/appPassword` 三个路由，泄露了不用改主密码
- **IMAP 目录**：合并 INBOX（可跨名下在册邮箱）、已发送、草稿箱、自定义文件夹 `2:<folderId>`
- 接入步骤、bridge 契约与 relay 侧改造见 [doc/BRIDGE.md](doc/BRIDGE.md)

### 2. 登录规则与数据模型上的几处修正

- **三个登录入口分开定规则**：网页端 `/api/login` 只认登录邮箱；`appPassword` 与 `/bridge/login` 允许子地址（协议客户端没法过人机验证）
- **INBOX 合并视图排除已注销邮箱**，子地址登录只返回自己的邮件
- **自定义文件夹挂在邮箱上，不挂在用户上**：一个人有多个地址时文件夹不会串（`folder.account_id`）
- **schema 迁移触发条件与设置缓存版本解耦**（`DB_VERSION=400` / `SETTING_VERSION=300`），改结构不再被缓存版本号绊住

### 3. 界面

- **三列分工**：侧栏放邮箱列表，中列放邮件导航与文件夹，右列放邮件列表；管理页与设置页把中列整列让出
- **AA Liquid Glass 深色主题层**：纯色画布、玻璃只给浮层、圆角 8 / 10 / 14 / 18 / 999；**只保留深色**，主题切换已删除
- **截图脚手架** `doc/ui/harness.py`：只读 dist + 桩接口 + 多步点击，改完界面自己就能复现截图

## 界面

| | |
|---|---|
| ![收件箱](doc/ui/inbox-dark.png) | ![三列布局](doc/ui/layout-dark.png) |
| ![邮件详情](doc/ui/detail-dark.png) | ![撰写器](doc/ui/compose-dark.png) |

更多：[文件夹视图](doc/ui/folder-view-dark.png) · [邮箱管理](doc/ui/accounts-dark.png) · [个人设置](doc/ui/settings-dark.png) · [系统设置](doc/ui/sys-settings-dark.png) · [登录页](doc/ui/login-dark.png)；
全部截图由 `harness.py` 用桩数据生成，不连真实后端。

## 快速开始

### 本地跑起来

```bash
pnpm install --prefix mail-worker
pnpm install --prefix mail-vue

# 后端：wrangler dev，读 mail-worker/wrangler.toml
cd mail-worker && pnpm dev

# 前端：另开一个终端
pnpm --prefix mail-vue run dev
```

D1 / KV / R2 绑定与 `jwt_secret` 怎么填见 [doc/FORK.md](doc/FORK.md) §1.1。仓库里那份 `wrangler.toml` 用 `skip-worktree` 锁着本地真值，**别提交**。

### 部署

```bash
cd mail-worker && pnpm deploy      # 读你本地那份 wrangler.toml
```

CI 走 `.github/workflows/deploy-cloudflare.yml`，通过 `D1_DATABASE_ID` / `KV_NAMESPACE_ID` / `JWT_SECRET` 等 secrets 注入，仓库里不放真值。

### 改完先过门禁

```bash
cd mail-worker && ./node_modules/.bin/vitest run   # 10 spec / 72 用例
pnpm --prefix mail-vue run build                   # 前端产物
```

## 与上游同步

```bash
scripts/sync-upstream.sh     # 自带：测试 → ff-only 合并 → 测试 → 构建
```

- 上游有安全修复史（DOMPurify XSS、附件 XSS、权限漏洞、TG Mini App XSS），**不要长期不合并**
- **部署锁 tag，不跟 main 头**：`git checkout v3.6.1` 后再部署
- 当前状态：`git rev-list --left-right --count upstream/main...main` → 领先若干 / 落后 0；每次同步的记录见 [doc/FORK.md](doc/FORK.md) §1.2

## 功能一览

**上游能力**

- 💰 **低成本**：Workers + D1 + KV + R2，按量计费
- 📧 **收发与群发**：Cloudflare Email Service 或 Resend
- 📦 **附件**：R2 存储，支持内嵌图
- 🔔 **邮件推送**：TG 机器人 / 转发邮箱 / Webhook
- 🛡️ **权限控制**：RBAC，用户、邮件、资源细粒度
- 📡 **开放 API**：批量建用户、多条件查邮件
- 🔢 **验证码识别**：Workers AI
- 📈 **数据可视化**：ECharts
- 🎨 **个性化**：网站标题、网站背景（整站模糊铺底）、透明度
- 🤖 **人机验证**：Turnstile
- 💻 **响应式**：适配 PC 与手机浏览器

**本分叉新增**

- 📨 **协议接入**：SMTP / IMAP / POP3 + 应用专用密码
- 🗂️ **自定义文件夹**：新建 / 改名 / 删除，邮件移动，按文件夹过滤
- 🌙 **深色主题层**：三列布局 + Liquid Glass 浮层（不含浅色模式）

## 技术栈

- **平台**：[Cloudflare Workers](https://developers.cloudflare.com/workers/)
- **Web 框架**：[Hono](https://hono.dev/)
- **ORM**：[Drizzle](https://orm.drizzle.team/)
- **前端框架**：[Vue 3](https://vuejs.org/)
- **UI 框架**：[Element Plus](https://element-plus.org/)
- **邮件发送**：[Cloudflare Email](https://developers.cloudflare.com/email-service/) / [Resend](https://resend.com/)
- **缓存**：[Cloudflare KV](https://developers.cloudflare.com/kv/)
- **数据库**：[Cloudflare D1](https://developers.cloudflare.com/d1/)
- **文件存储**：[Cloudflare R2](https://developers.cloudflare.com/r2/)
- **测试**：[Vitest](https://vitest.dev/) + [@cloudflare/vitest-pool-workers](https://developers.cloudflare.com/workers/testing/vitest-integration/)

## 目录结构

```
xiaopi-mail
├── mail-worker                    # worker 后端
│   ├── src
│   │   ├── api                    # api 接口层（含 bridge-api / folder-api / app-password-api）
│   │   ├── const                  # 项目常量
│   │   ├── dao                    # 数据访问层
│   │   ├── email                  # 邮件接收与解析
│   │   ├── entity                 # 数据库实体（email / folder / app-password …）
│   │   ├── error                  # 自定义异常
│   │   ├── hono                   # 框架配置、拦截器、全局异常
│   │   ├── i18n                   # 国际化
│   │   ├── init                   # 数据库与缓存初始化（含版本化迁移）
│   │   ├── model                  # 响应体封装
│   │   ├── security               # 身份与权限认证
│   │   ├── service                # 业务服务层（bridge / folder / login …）
│   │   ├── template               # 邮件模板
│   │   ├── utils                  # 工具类
│   │   └── index.js               # 入口
│   ├── test                       # 回归网：10 个 spec
│   ├── vitest.config.mjs          # 测试配置（cloudflareTest 插件）
│   ├── wrangler.test.toml         # 测试专用本地绑定
│   ├── package.json
│   └── wrangler.toml              # 部署配置（本地真值，skip-worktree）
│
├── mail-vue                       # vue 前端
│   ├── src
│   │   ├── axios                  # axios 配置
│   │   ├── components             # 自定义组件
│   │   ├── layout                 # 布局：aside / mail-nav / main / header / account / write
│   │   ├── perm                   # 权限与按权限挂载的路由
│   │   ├── request                # api 接口
│   │   ├── router                 # 路由配置
│   │   ├── store                  # pinia 状态
│   │   ├── style/aa-liquid-glass.css   # 深色主题层
│   │   ├── views                  # 页面
│   │   ├── main.js
│   │   └── style.css
│   └── package.json
│
├── doc                            # 文档与截图
│   ├── FORK.md                    # 分叉运维手册
│   ├── BRIDGE.md                  # 协议接入方案
│   ├── UI.md                      # 界面手册
│   ├── ui/                        # 验收截图 + harness.py
│   └── demo/                      # 上游演示图
├── scripts/sync-upstream.sh       # 上游同步脚本
└── .github/workflows/             # 部署流水线
```

## 文档地图

| 文档 | 内容 |
|---|---|
| [doc/FORK.md](doc/FORK.md) | 分叉运维：同步 SOP、测试门槛、二开四步法（加列 / 迁移 / 双份 i18n / API+前端）、必须知道的契约、与上游冲突的热点文件、变更清单 |
| [doc/BRIDGE.md](doc/BRIDGE.md) | SMTP / IMAP / POP3 接入、bridge 契约、三个登录入口的规则表、relay 侧改造指南 |
| [doc/UI.md](doc/UI.md) | 设计令牌映射、截图怎么复现、三条硬约束、反复踩到的六个坑 |

## 许可证

本项目采用 [MIT](LICENSE) 许可证，与上游 [maillab/cloud-mail](https://github.com/maillab/cloud-mail) 一致。
