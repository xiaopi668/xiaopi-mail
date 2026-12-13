<p align="center">
    <img src="doc/demo/logo.png" width="80px" />
    <h1 align="center">Xiaopi Mail</h1>
    <p align="center"><strong>An all-in-one email service platform on Cloudflare</strong></p>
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
    <p align="center"><a href="README.md">简体中文</a> | English | <a href="README-ja.md">日本語</a></p>
</p>

One domain is all you need to run a whole mail service: Worker + D1 + KV + R2, no servers, pay as you go.

This repository is a personal fork of [maillab/cloud-mail](https://github.com/maillab/cloud-mail). Every webmail feature from upstream is here; on top of it this fork adds three things — **real mail clients can connect**, **custom folders**, and **a dark UI**. The item-by-item diff is in [doc/FORK.md](doc/FORK.md).

> This file is a translation of [README.md](README.md); if the two disagree, the Chinese version wins.

## What this fork adds

Three directions, all covered by regression tests — 10 specs / 72 cases, one `vitest run` and you're done.

### 1. Mail clients can talk to it directly (upstream is webmail only)

A protocol bridge under `/api/bridge/*`, so SMTP / IMAP / POP3 clients can send and receive:

| Endpoint | Purpose |
|---|---|
| `POST /api/bridge/login` | Client login: any address you own works as the username, Turnstile skipped |
| `GET /api/bridge/mailboxes` · `uidState` · `messages` | Folder list, UID state, incremental fetch by UID |
| `PUT /api/bridge/flags` · `POST /api/bridge/append` | Read/star write-back, APPEND persisted (attachments and inline images included) |

- **App-specific passwords**: three routes under `/my/appPassword` — a leaked one never forces a master-password change
- **IMAP folders**: merged INBOX (can span every active mailbox you own), Sent, Drafts, and custom folders as `2:<folderId>`
- Setup steps, the bridge contract and the relay-side changes are in [doc/BRIDGE.md](doc/BRIDGE.md)

### 2. Login rules and data-model corrections

- **Three login entries with separate rules**: the web `/api/login` accepts only the login email; `appPassword` and `/bridge/login` also accept sub-addresses (protocol clients cannot solve a captcha)
- **The merged INBOX excludes deleted mailboxes**; logging in as a sub-address returns only that address's mail
- **Custom folders belong to a mailbox, not to a user** — with several addresses per person, folders no longer bleed across them (`folder.account_id`)
- **Schema-migration triggering is decoupled from the settings-cache version** (`DB_VERSION=400` / `SETTING_VERSION=300`), so structure changes are no longer held back by a cache version number

### 3. UI

- **Three columns**: sidebar for the mailbox list, middle column for mail navigation and folders, right column for the message list; admin and settings pages give the whole middle column back
- **AA Liquid Glass dark theme layer**: flat solid canvas, glass only on floating layers, radius scale 8 / 10 / 14 / 18 / 999. **Dark only** — the light theme and its switcher are gone
- **Screenshot harness** `doc/ui/harness.py`: serves the built dist with stubbed APIs, supports multi-step clicks — UI changes reproduce their own screenshots

## Screenshots

| | |
|---|---|
| ![Inbox](doc/ui/inbox-dark.png) | ![Three-column layout](doc/ui/layout-dark.png) |
| ![Message detail](doc/ui/detail-dark.png) | ![Composer](doc/ui/compose-dark.png) |

More: [folder view](doc/ui/folder-view-dark.png) · [mailbox manager](doc/ui/accounts-dark.png) · [personal settings](doc/ui/settings-dark.png) · [system settings](doc/ui/sys-settings-dark.png) · [login](doc/ui/login-dark.png).
All screenshots come from `harness.py` with stub data — no real backend involved.

## Quick start

### Run it locally

```bash
pnpm install --prefix mail-worker
pnpm install --prefix mail-vue

# backend: wrangler dev, reads mail-worker/wrangler.toml
cd mail-worker && pnpm dev

# frontend: in another terminal
pnpm --prefix mail-vue run dev
```

D1 / KV / R2 bindings and `jwt_secret` are explained in [doc/FORK.md](doc/FORK.md) §1.1. The `wrangler.toml` in this working tree holds your real values and is pinned with `skip-worktree` — **do not commit it**.

### Deploy

```bash
cd mail-worker && pnpm deploy      # reads your local wrangler.toml
```

CI runs `.github/workflows/deploy-cloudflare.yml` and injects `D1_DATABASE_ID` / `KV_NAMESPACE_ID` / `JWT_SECRET` from repository secrets; no real values live in git.

### Run the gate before you push

```bash
cd mail-worker && ./node_modules/.bin/vitest run   # 10 specs / 72 cases
pnpm --prefix mail-vue run build                   # frontend bundle
```

## Syncing with upstream

```bash
scripts/sync-upstream.sh     # tests → ff-only merge → tests → build
```

- Upstream has a security-fix history (DOMPurify XSS, attachment XSS, permission flaws, Telegram Mini App XSS) — **do not go long without merging**
- **Pin deployments to tags, not to the tip of main**: `git checkout v3.6.1` before deploying
- Current state: `git rev-list --left-right --count upstream/main...main` → ahead several / behind 0; every sync is logged in [doc/FORK.md](doc/FORK.md) §1.2

## Features

**From upstream**

- 💰 **Low cost**: Workers + D1 + KV + R2, usage-based billing
- 📧 **Send and broadcast**: Cloudflare Email Service or Resend
- 📦 **Attachments**: stored in R2, inline images supported
- 🔔 **Push notifications**: Telegram bot / forwarding address / webhook
- 🛡️ **Permission control**: RBAC down to users, mail and resources
- 📡 **Open API**: bulk user creation, multi-condition mail search
- 🔢 **Verification-code detection**: Workers AI
- 📈 **Data visualization**: ECharts
- 🎨 **Personalization**: site title, site background (blurred full-page backdrop), opacity
- 🤖 **Human verification**: Turnstile
- 💻 **Responsive**: fits desktop and most mobile browsers

**Added in this fork**

- 📨 **Protocol access**: SMTP / IMAP / POP3 with app-specific passwords
- 🗂️ **Custom folders**: create / rename / delete, move mail, filter by folder
- 🌙 **Dark theme layer**: three-column layout plus Liquid Glass floating layers (no light mode)

## Tech stack

- **Platform**: [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- **Web framework**: [Hono](https://hono.dev/)
- **ORM**: [Drizzle](https://orm.drizzle.team/)
- **Frontend**: [Vue 3](https://vuejs.org/)
- **UI**: [Element Plus](https://element-plus.org/)
- **Mail sending**: [Cloudflare Email](https://developers.cloudflare.com/email-service/) / [Resend](https://resend.com/)
- **Cache**: [Cloudflare KV](https://developers.cloudflare.com/kv/)
- **Database**: [Cloudflare D1](https://developers.cloudflare.com/d1/)
- **File storage**: [Cloudflare R2](https://developers.cloudflare.com/r2/)
- **Testing**: [Vitest](https://vitest.dev/) + [@cloudflare/vitest-pool-workers](https://developers.cloudflare.com/workers/testing/vitest-integration/)

## Project layout

```
xiaopi-mail
├── mail-worker                    # worker backend
│   ├── src
│   │   ├── api                    # API layer (incl. bridge-api / folder-api / app-password-api)
│   │   ├── const                  # project constants
│   │   ├── dao                    # data access
│   │   ├── email                  # inbound mail handling and parsing
│   │   ├── entity                 # DB entities (email / folder / app-password …)
│   │   ├── error                  # custom exceptions
│   │   ├── hono                   # framework wiring, interceptors, global error handling
│   │   ├── i18n                   # internationalization
│   │   ├── init                   # DB and cache init (versioned migrations)
│   │   ├── model                  # response wrappers
│   │   ├── security               # authentication and authorization
│   │   ├── service                # business services (bridge / folder / login …)
│   │   ├── template               # mail templates
│   │   ├── utils                  # utilities
│   │   └── index.js               # entry point
│   ├── test                       # regression suite: 10 specs
│   ├── vitest.config.mjs          # test config (cloudflareTest plugin)
│   ├── wrangler.test.toml         # test-only local bindings
│   ├── package.json
│   └── wrangler.toml              # deploy config (real local values, skip-worktree)
│
├── mail-vue                       # vue frontend
│   ├── src
│   │   ├── axios                  # axios setup
│   │   ├── components             # shared components
│   │   ├── layout                 # layout: aside / mail-nav / main / header / account / write
│   │   ├── perm                   # permission helpers and permission-gated routes
│   │   ├── request                # API wrappers
│   │   ├── router                 # route table
│   │   ├── store                  # pinia stores
│   │   ├── style/aa-liquid-glass.css   # dark theme layer
│   │   ├── views                  # pages
│   │   ├── main.js
│   │   └── style.css
│   └── package.json
│
├── doc                            # docs and screenshots
│   ├── FORK.md                    # fork operations handbook
│   ├── BRIDGE.md                  # protocol access plan
│   ├── UI.md                      # UI handbook
│   ├── ui/                        # acceptance screenshots + harness.py
│   └── demo/                      # upstream demo images
├── scripts/sync-upstream.sh       # upstream sync script
└── .github/workflows/             # deployment pipeline
```

## Documentation map

| Doc | Contents |
|---|---|
| [doc/FORK.md](doc/FORK.md) | Fork operations: sync SOP, test gate, the four-step extension recipe (add a column / migration / both i18n files / API + frontend), contracts you must know, files that conflict with upstream, change list |
| [doc/BRIDGE.md](doc/BRIDGE.md) | SMTP / IMAP / POP3 setup, bridge contract, the three-login-entry rules table, relay-side changes |
| [doc/UI.md](doc/UI.md) | Design-token mapping, how to reproduce screenshots, the three hard constraints, the six traps hit so far |

## License

Released under the [MIT](LICENSE) license, same as upstream [maillab/cloud-mail](https://github.com/maillab/cloud-mail).
