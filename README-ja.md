<p align="center">
    <img src="doc/demo/logo.png" width="80px" />
    <h1 align="center">Xiaopi Mail</h1>
    <p align="center"><strong>Cloudflare 上で動くオールインワンのメールサービス基盤</strong></p>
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
    <p align="center"><a href="README.md">简体中文</a> | <a href="README-en.md">English</a> | 日本語</p>
</p>

ドメインが 1 つあれば、メールサービス一式を動かせます。Worker + D1 + KV + R2、サーバー不要、従量課金です。

本リポジトリは [maillab/cloud-mail](https://github.com/maillab/cloud-mail) の個人フォークです。上流のウェブメール機能はすべて入ったうえで、このフォークは三つを追加しています — **メールクライアントから直接つながる**、**カスタムフォルダ**、**ダークな UI**。差分の一覧は [doc/FORK.md](doc/FORK.md) にあります。

> このファイルは [README.md](README.md) の翻訳です。内容に差がある場合は中国語版が正となります。

## このフォークが追加したもの

三つの方向性で、いずれも回帰テストで裏付けています — 10 spec / 72 ケース、`vitest run` 一発で通ります。

### 1. メールクライアントが直接つながる（上流はウェブのみ）

`/api/bridge/*` のプロトコルブリッジにより、SMTP / IMAP / POP3 クライアントがそのまま送受信できます:

| エンドポイント | 用途 |
|---|---|
| `POST /api/bridge/login` | クライアントログイン: 自分名義の任意のアドレスをユーザー名にでき、Turnstile はスキップ |
| `GET /api/bridge/mailboxes` · `uidState` · `messages` | フォルダ一覧、UID 状態、UID による差分取得 |
| `PUT /api/bridge/flags` · `POST /api/bridge/append` | 既読・スターの書き戻し、APPEND の保存（添付とインライン画像を含む） |

- **アプリ専用パスワード**: `/my/appPassword` の 3 ルート。漏れてもマスターパスワードを変えずに済みます
- **IMAP フォルダ**: 統合 INBOX（名義の有効なメールボックスをまたげる）、送信済み、下書き、カスタムフォルダ `2:<folderId>`
- 接続手順、ブリッジの契約、relay 側の改修は [doc/BRIDGE.md](doc/BRIDGE.md) に

### 2. ログイン規則とデータモデルの修正

- **3 つのログイン入口で規則を分離**: ウェブの `/api/login` はログイン用メールアドレスのみ、`appPassword` と `/bridge/login` はサブアドレスも許可（プロトコルクライアントはキャプチャを解けません）
- **統合 INBOX は削除済みメールボックスを除外**、サブアドレスでログインすればそのアドレスのメールだけを返します
- **カスタムフォルダはユーザーではなくメールボックスに紐づく** — 1 人で複数アドレスを持ってもフォルダが混ざりません（`folder.account_id`）
- **スキーマ移行の発火条件を設定キャッシュのバージョンから分離**（`DB_VERSION=400` / `SETTING_VERSION=300`）、構造変更がキャッシュのバージョン番号に足を取られなくなります

### 3. UI

- **3 カラム構成**: サイドバーがメールボックス一覧、中央カラムがメールナビとフォルダ、右カラムがメール一覧。管理ページと設定ページでは中央カラムを丸ごと譲ります
- **AA Liquid Glass のダークテーマ層**: ベタ塗りのキャンバス、ガラスは浮層のみ、角丸は 8 / 10 / 14 / 18 / 999。**ダークのみ**で、ライトテーマと切替は廃止
- **スクリーンショット用ハーネス** `doc/ui/harness.py`: ビルド済み dist をスタブ API で配信し、多段クリックにも対応。UI を変えたら自分でスクリーンショットを再現できます

## スクリーンショット

| | |
|---|---|
| ![受信トレイ](doc/ui/inbox-dark.png) | ![3 カラム](doc/ui/layout-dark.png) |
| ![メール詳細](doc/ui/detail-dark.png) | ![作成画面](doc/ui/compose-dark.png) |

その他: [フォルダ表示](doc/ui/folder-view-dark.png) · [メールボックス管理](doc/ui/accounts-dark.png) · [個人設定](doc/ui/settings-dark.png) · [システム設定](doc/ui/sys-settings-dark.png) · [ログイン](doc/ui/login-dark.png)。
スクリーンショットはすべて `harness.py` がスタブデータで生成したもので、実際のバックエンドには接続していません。

## クイックスタート

### ローカルで動かす

```bash
pnpm install --prefix mail-worker
pnpm install --prefix mail-vue

# バックエンド: wrangler dev（mail-worker/wrangler.toml を読む）
cd mail-worker && pnpm dev

# フロントエンド: 別ターミナルで
pnpm --prefix mail-vue run dev
```

D1 / KV / R2 のバインディングと `jwt_secret` の設定は [doc/FORK.md](doc/FORK.md) §1.1 を参照。作業ツリーの `wrangler.toml` は実値を `skip-worktree` で固定しているので、**コミットしないでください**。

### デプロイ

```bash
cd mail-worker && pnpm deploy      # ローカルの wrangler.toml を読む
```

CI は `.github/workflows/deploy-cloudflare.yml` を使い、`D1_DATABASE_ID` / `KV_NAMESPACE_ID` / `JWT_SECRET` などのシークレットを注入します。リポジトリに実値は置きません。

### 変更したらまずゲートを通す

```bash
cd mail-worker && ./node_modules/.bin/vitest run   # 10 spec / 72 ケース
pnpm --prefix mail-vue run build                   # フロントの成果物
```

## 上流との同期

```bash
scripts/sync-upstream.sh     # テスト → ff-only マージ → テスト → ビルド
```

- 上流にはセキュリティ修正の履歴があります（DOMPurify XSS、添付 XSS、権限の不備、Telegram Mini App XSS）。**長期間マージしないのは危険です**
- **デプロイはタグ固定、main の先頭を追わない**: `git checkout v3.6.1` してからデプロイ
- 現在の状態: `git rev-list --left-right --count upstream/main...main` → 先行あり / 遅れ 0。同期の記録は [doc/FORK.md](doc/FORK.md) §1.2 に

## 機能一覧

**上流の機能**

- 💰 **低コスト**: Workers + D1 + KV + R2、従量課金
- 📧 **送信と一斉送信**: Cloudflare Email Service または Resend
- 📦 **添付ファイル**: R2 に保存、インライン画像にも対応
- 🔔 **メール通知**: Telegram ボット / 転送先メールボックス / Webhook
- 🛡️ **権限管理**: RBAC でユーザー、メール、リソースまで細かく制御
- 📡 **オープン API**: ユーザーの一括作成、条件を指定したメール検索
- 🔢 **認証コードの認識**: Workers AI
- 📈 **データの可視化**: ECharts
- 🎨 **カスタマイズ**: サイトタイトル、サイト背景（全画面にぼかして敷く）、透明度
- 🤖 **人機検証**: Turnstile
- 💻 **レスポンシブ**: PC とほとんどのモバイルブラウザに対応

**このフォークで追加**

- 📨 **プロトコル接続**: SMTP / IMAP / POP3 + アプリ専用パスワード
- 🗂️ **カスタムフォルダ**: 作成 / 名前変更 / 削除、メールの移動、フォルダでの絞り込み
- 🌙 **ダークテーマ層**: 3 カラムレイアウト + Liquid Glass の浮層（ライトモードなし）

## 技術スタック

- **プラットフォーム**: [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- **Web フレームワーク**: [Hono](https://hono.dev/)
- **ORM**: [Drizzle](https://orm.drizzle.team/)
- **フロントエンド**: [Vue 3](https://vuejs.org/)
- **UI**: [Element Plus](https://element-plus.org/)
- **メール送信**: [Cloudflare Email](https://developers.cloudflare.com/email-service/) / [Resend](https://resend.com/)
- **キャッシュ**: [Cloudflare KV](https://developers.cloudflare.com/kv/)
- **データベース**: [Cloudflare D1](https://developers.cloudflare.com/d1/)
- **ファイル保管**: [Cloudflare R2](https://developers.cloudflare.com/r2/)
- **テスト**: [Vitest](https://vitest.dev/) + [@cloudflare/vitest-pool-workers](https://developers.cloudflare.com/workers/testing/vitest-integration/)

## ディレクトリ構成

```
xiaopi-mail
├── mail-worker                    # worker バックエンド
│   ├── src
│   │   ├── api                    # API 層（bridge-api / folder-api / app-password-api を含む）
│   │   ├── const                  # 定数
│   │   ├── dao                    # データアクセス
│   │   ├── email                  # 受信メールの処理と解析
│   │   ├── entity                 # DB エンティティ（email / folder / app-password …）
│   │   ├── error                  # 独自例外
│   │   ├── hono                   # フレームワーク設定、インターセプタ、共通例外処理
│   │   ├── i18n                   # 国際化
│   │   ├── init                   # DB とキャッシュの初期化（バージョン付き移行）
│   │   ├── model                  # レスポンス整形
│   │   ├── security               # 認証と認可
│   │   ├── service                # 業務サービス（bridge / folder / login …）
│   │   ├── template               # メールテンプレート
│   │   ├── utils                  # ユーティリティ
│   │   └── index.js               # エントリポイント
│   ├── test                       # 回帰スイート: 10 spec
│   ├── vitest.config.mjs          # テスト設定（cloudflareTest プラグイン）
│   ├── wrangler.test.toml         # テスト専用のローカルバインディング
│   ├── package.json
│   └── wrangler.toml              # デプロイ設定（実値はローカル、skip-worktree）
│
├── mail-vue                       # vue フロントエンド
│   ├── src
│   │   ├── axios                  # axios 設定
│   │   ├── components             # 共通コンポーネント
│   │   ├── layout                 # レイアウト: aside / mail-nav / main / header / account / write
│   │   ├── perm                   # 権限ヘルパーと権限付きルート
│   │   ├── request                # API ラッパー
│   │   ├── router                 # ルート定義
│   │   ├── store                  # pinia ストア
│   │   ├── style/aa-liquid-glass.css   # ダークテーマ層
│   │   ├── views                  # ページ
│   │   ├── main.js
│   │   └── style.css
│   └── package.json
│
├── doc                            # ドキュメントとスクリーンショット
│   ├── FORK.md                    # フォーク運用マニュアル
│   ├── BRIDGE.md                  # プロトコル接続の設計
│   ├── UI.md                      # UI マニュアル
│   ├── ui/                        # 受け入れスクリーンショット + harness.py
│   └── demo/                      # 上流のデモ画像
├── scripts/sync-upstream.sh       # 上流同期スクリプト
└── .github/workflows/             # デプロイパイプライン
```

## ドキュメントマップ

| ドキュメント | 内容 |
|---|---|
| [doc/FORK.md](doc/FORK.md) | フォーク運用: 同期手順、テストゲート、二開発の 4 ステップ（カラム追加 / 移行 / i18n 2 ファイル / API+フロント）、知っておくべき契約、上流と衝突するファイル、変更一覧 |
| [doc/BRIDGE.md](doc/BRIDGE.md) | SMTP / IMAP / POP3 の接続、ブリッジの契約、3 つのログイン入口の規則表、relay 側の改修ガイド |
| [doc/UI.md](doc/UI.md) | デザイントークンの対応、スクリーンショットの再現手順、3 つのハード制約、これまでに踏んだ 6 つの罠 |

## ライセンス

本プロジェクトは [MIT](LICENSE) ライセンスです。上流の [maillab/cloud-mail](https://github.com/maillab/cloud-mail) と同じです。
