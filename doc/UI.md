# UI.md — 界面设计层（AA Liquid Glass）

设计来源：`~/Documents/deepseek-harness/default-workspace/agents-anywhere-design`
（对 web.agents-anywhere.com 的浏览器计算样式实测拆解，非目测）

实现文件：`mail-vue/src/style/aa-liquid-glass.css`，在 `main.js` 里紧跟
`element-plus/theme-chalk/dark/css-vars.css` 之后引入——顺序很重要，否则 Element Plus
的暗色变量会把我们的映射覆盖回去。

---

## 一、这套设计的三条硬约束

1. **画布是纯色**。没有渐变、网格、噪点、光斑、壁纸。原先登录页 `#login-box` 的
   `linear-gradient(#2980b9 → #6dd5fa → #fff)` 和五朵动画云全部移除。
2. **玻璃只给"浮在内容之上"的层**：弹层、浮层、对话框、通知。列表、卡片、侧栏用实心色。
   理由是纯黑画布上玻璃静止时看不见，它表达的是**层级**，不是装饰。
3. **玻璃上不叠高光**，否则立刻变塑料。

三层材质：

| 层 | 材质 | 用在哪 |
|---|---|---|
| 底 | `#0a0a0a` | 画布、侧栏、会话区 |
| 中 | `#171717` + `1px rgba(255,255,255,.1)` | 列表行 hover、登录卡片、弹层底色 |
| 上 | `color-mix(card 70%, transparent)` + `blur(24px) saturate(140%)` | 对话框、下拉、通知、消息条 |

## 二、令牌映射（只覆盖变量，不动组件结构）

`aa-liquid-glass.css` 做了四组映射：

1. **自有令牌** `--aa-canvas / --aa-card / --aa-elevated / --aa-text / --aa-text-muted /
   --aa-hairline / --aa-radius*`
2. **Element Plus 变量**：`--el-bg-color*`、`--el-text-color-*`、`--el-border-color-*`、
   `--el-fill-color-*`、`--el-border-radius-*`、`--el-box-shadow*`
3. **项目自有变量**（`style.css` 里那批）：`--aside-backgound`、
   `--aside-menu-active-background`、`--email-hover-background`、`--settings-page-background`、
   `--scrollbar-track-color` …
4. **组件外壳**：`.compose-bar`、`.search-placeholder`、`.email-row`、`.header`、
   `.header-actions`、`.github`（登录页右下角外链）

**主色 `--el-color-primary` 设为 `#e5e5e5`**（近白），因为 AA 界面本身不出彩色：
行动色就是"白色胶囊 + 深色字"。`html.dark .el-button--primary` 显式把文字压成 `#0a0a0a`，
否则 Element 默认白字会变成白底白字。浅色主题的行动色反过来是深色胶囊（`#171717`）。

## 三、当前效果

| 视图 | 截图 |
|---|---|
| 登录页 | ![登录页](./ui/login-dark.png) |
| 收件箱 | ![收件箱](./ui/inbox-dark.png) |
| 邮件详情 | ![详情](./ui/detail-dark.png) |
| 个人设置 | ![设置](./ui/settings-dark.png) |
| 撰写器 | ![撰写](./ui/compose-dark.png) |
| 邮箱列表（账户面板） | ![账户](./ui/accounts-dark.png) |
| 右键菜单 | ![菜单](./ui/menu-dark.png) |
| 布局（侧栏邮箱 / 中列文件夹） | ![布局](./ui/layout-dark.png) |
| 文件夹视图 | ![文件夹](./ui/folders-dark.png) |

### 截图怎么复现

`doc/ui/harness.py` 会起一个只读 dist 的本地服务：桩接口 + 自动登录 + 可选自动点击。

```bash
pnpm --prefix mail-vue run build
python3 doc/ui/harness.py --port 8942 --stage /inbox --click ".email-row" &
chrome --headless=new --window-size=1440,900 --virtual-time-budget=15000 \
       --screenshot=doc/ui/detail-dark.png http://127.0.0.1:8942/__shot
```

- `--stage` 登录后落到的路径；`--click` 页面就绪后自动点的选择器（进详情、开撰写器都靠它）
- 点击是**重试式**的：虚拟列表会在数据刷新时重建行节点，单次点击容易落在被替换的旧节点上
- `--theme light` 可切浅色
- `--probe "<js 表达式>"` 在点击稳定后求值，把结果写进页面里的 `#probeout`（配合 `--dump-dom` 读出来）。
  定位"到底是哪个元素在画背景/圆角"就靠它，比盲猜选择器快得多

数据是桩接口返回的示例邮件，不连真实后端，也不写入仓库。

## 四、详情页 / 设置页 / 撰写器的处理

| 位置 | 改了什么 | 为什么 |
|---|---|---|
| 邮件正文 | `--message-block-color` 置为透明，正文改成白纸卡片（白底 + 14px 圆角 + 发丝线 + 投影，内边距 22/26） | 原先暗色下会盖一层 `rgba(30,30,30,.2)` 把白底压成灰底，既脏又和画布糊在一起。正文是"内容"，保留自己的颜色，但外框要和画布分层 |
| 详情标题/元信息 | 标题 22px/600/-0.02em，元信息 13px + muted | 原先标题过大、和发件人信息挤在一起 |
| 设置页分区标题 | 13px/600 + letter-spacing，muted 色 | 原先是粗体大字，抢内容层级 |
| "修改"链接 | 强制正文色 + 下划线（`!important`） | 组件 scoped 样式在懒加载时晚于全局样式注入，同特异性会反超，只能提权 |
| 主题预览缩略图 | 强调条从 `#91caff` / `#409eff` 换成中性灰 | 缩略图应该如实反映主题，蓝条是旧品牌色 |
| 撰写器 | `.send::before` 加全屏 scrim（`rgba(0,0,0,.42)` + `blur(18px) saturate(120%)`），`.write-box` 用 `#1f1f1f 55%` + `blur(24px)` + 18px 圆角，两者都需 `!important` | 它浮在列表之上，属于"上层"玻璃。**但纯黑画布上玻璃静止时本来就看不见**——必须先有 scrim 把下面的内容模糊出来，面板才有可透之物 |
| 编辑器工具栏 | 覆盖 TinyMCE 的 `[aria-pressed=true]` / `.tox-listbox--selected` 等选中态 | 字号下拉之类仍是 oxide 默认蓝 |

## 五、圆角与浮层的收口

### 5.1 圆角统一到一套标尺

| 位置 | 原值 | 现在 | 说明 |
|---|---|---|---|
| 账户卡 `.item` | 8px + `#171717`；选中态 `#39393A` | 14px + 发丝线；选中 `#262626` | 选中态那个 `#39393A` 超出 AA 的灰阶（画布 `#0a0a0a` / 卡 `#171717` / accent `#262626`），看着像别家的浅灰块 |
| 邮件列表区 `.email-container` | 0 | 左上角 18px + `overflow: hidden` | 让它读作"浮在画布上的一张纸"，而不是一条直边 |
| `.main-view` | 0 | 左上角 18px | 同上，路由切换时底下的画布露一条圆角 |
| 菜单 | 0 padding、0 圆角、`10px 14px 5px` 上下不对称 | 外壳 14px；内层 6px padding、item 8px 圆角、`8px 10px` | 圆角标尺必须一致，否则同一屏里出现 4/8/10/14 四种弧 |
| 账户卡图标 | 模板写死 brand 色：`#fccb1a` 信封、`#23c4f1` 文件夹、多色剪贴板 | `filter: grayscale(1)` + `opacity .78`，hover 提亮 | 多色 SVG 改不动 `color`；形状本身就能区分"全部接收"状态，不需要靠颜色 |

标尺：`8 / 10 / 14 / 18 / 9999`，分别用于 badge、输入框、卡片与菜单、浮层面板、胶囊。

图标另有一条：**控件不承载品牌色**。账户卡里的信封/文件夹/剪贴板原本是 `#fccb1a` / `#23c4f1`
和多色图标，在近黑画布上跳成亮块；统一 `grayscale(1)` 后形状仍然区分状态，视觉回到灰阶。
即使图标来自 `flat-color-icons` 这类多色集，滤镜也照样生效——比在模板里换单色图标省事且不动组件。

### 5.2 浮层玻璃：已生效，但看不见是正常的

用 `--probe` 读右键菜单的计算样式：

```
popper cls=el-popper is-pure is-light el-tooltip el-dropdown__popper
bg=oklab(0.204625 … / 0.7)   blur=blur(24px) saturate(1.4)
radius=14px                  border=1px rgba(255,255,255,0.1)
```

也就是说菜单已经吃到了 `.el-popper` 那条玻璃规则。它看起来"没有玻璃"，和撰写器是同一个原因——下面没有可透之物。
**菜单不该加 scrim**（会闪、会挡点击），所以接受现状：浮层在内容上方时才显形，这正是 AA 的设计意图。

> 已知工具限制：用户信息弹层是 `el-dropdown` 的 hover 触发，合成事件（`mouseenter` / `pointerenter`）
> 打不开它，`--event hover` 对这类组件无效。它和右键菜单共用同一条 `.el-popper` 规则，样式一致性由规则保证。

## 5.3 三列职责：侧栏 / 中列 / 列表

| 位置 | 内容 | 说明 |
|---|---|---|
| 侧栏 | 撰写按钮 · **邮箱列表**（当前账号高亮，点击切换）· 个人设置 · 管理组 | 切换邮箱会清掉 `?folderId`，避免停在新邮箱不存在的文件夹上 |
| 中列 260px | **邮件导航**：收件箱 / 已发送 / 草稿箱 / 星标邮件 → **文件夹**（`+` 新建、刷新、计数、hover `•••` 改名删除） | 已发送与草稿箱需要 `email:send` 权限，无权限时整项不渲染（与原侧栏 `v-perm` 行为一致） |
| 右列 | 邮件列表 | 文件夹视图下按 `?folderId` 过滤，面包屑显示文件夹名 |
| 邮箱管理（全部接收 / 改名 / 置顶 / 删除） | 侧栏「邮箱」标题右侧 `+` 打开的抽屉 | 复用原 `layout/account` 组件，功能未删；开关是 `uiStore.mailboxPanelShow` |

踩到的两个坑：

1. `uiStore.accountShow` 是**持久化**的旧状态，还被 `layout/main` 的 resize 逻辑设成"桌面端 true"。
   直接拿它当抽屉开关，抽屉一进页面就自动打开、把整个界面压暗。改用独立字段后正常。
2. `accountShow` 在 `email-scroll`、`header` 里还有别的用途（列表列宽、图标显隐），**不能当新开关复用**。

## 六、验收过的点

- `pnpm --prefix mail-vue run build` 通过（CSS 走同一套 Vite 产物，无额外依赖）
- 暗色：登录页、收件箱、侧栏选中态、顶栏分隔、列表 hover、下拉/对话框/通知玻璃
- 浅色：登录页不被渐变污染、行动色为深色胶囊、其余保持原样
- 移动端断点（`<768px`）未改：登录卡片仍占满宽度，只去掉圆角与投影

## 七、这一层没做的事（有意留白）

- **没有重排信息结构**。列表行高、虚拟滚动的 item 尺寸、路由与数据流全部原样，避免
  动到 `email-scroll` 的虚拟列表计算。
- **没有做玻璃的递进模糊**（design 包里的 `glass.js`）。那用于顶栏滚动时的分层模糊，
  本项目顶栏不承载滚动内容，加了也看不见。
- **星标、验证码高亮等状态色保留彩色**。AA 允许颜色出现在内容和状态里，界面骨架仍然只有白灰。
- **`loginOpacity` 设置项在暗色下不再影响卡片**：卡片固定为 `#171717` 实心。若需要保留
  该设置，把 `.container` 的 `background` 改回 `v-bind(loginOpacity)` 即可，但暗色下玻璃感会消失。

## 八、三条反复踩到的坑

### 8.1 纯黑画布上，玻璃必须配 scrim

AA 文档写得很直白："因为底色是纯黑，玻璃在静止状态下几乎看不见 —— 只有内容滚到它下面时才现形"。
撰写器第一版只改了面板本身（半透明 + blur），结果仍是一块深色板：面板下面就是 `#0a0a0a` 画布，
**没有可透的东西**，blur 再大也是黑的。用 `--probe` 读出来的证据是：面板内亮度 40，遮罩区 22，
差 18 个色阶——看着像没有玻璃，因为确实没东西可透。

正确做法是先给浮层加一层 scrim（官网 dialog 用的就是 `blur(7px)` + `rgba(0,0,0,.6)`）：

```css
html.dark .send::before {
  content: ""; position: absolute; inset: 0; z-index: 0;
  background: rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(18px) saturate(120%);
  pointer-events: none;
}
```

scrim 先把整屏内容模糊成"可透之物"，面板那层半透明才读得出厚度。
注意 `.write-box` 要 `position: relative; z-index: 1`，否则被 scrim 盖住。

### 8.2 别拿通用类名当浮层锚点

撰写器的整屏 scrim 最初挂在 `.send::before` 上，结果详情页的**发件信息被一层 blur + 42% 黑盖住**，
看起来像"被挡住了"。原因很蠢也很典型：`.send` 是通用类名 —— 撰写器外壳叫 `.send`，
邮件详情里"发件人"那一行也叫 `.send`。`position: absolute; inset: 0` 的伪元素于是在详情页锚到了
另一个 `.send`，把邮件头糊掉。

判定过程（值得复用）：

| 步骤 | 手段 | 结论 |
|---|---|---|
| 1 | `getComputedStyle` 读颜色/透明度/滤镜 | 全部正常（#fafafa、opacity 1、无 filter） |
| 2 | `elementsFromPoint` 找覆盖层 | 只返回文字节点，没有"盖在上面的元素" |
| 3 | 扫描所有 rect 覆盖该点、且 `pointer-events: none` 的元素 | 只列出布局容器 |
| 4 | 给可疑元素注入背景色再截图 | **盒子画得出、文字不画** → 不是盒模型问题 |
| 5 | 按行号二分主题文件 + 截图比对 | 定位到 `.send::before` 那一段 |
| 6 | `getComputedStyle(el, '::before')` | `content=""`、`backdrop-filter: blur(18px)`、`background: rgba(0,0,0,.42)` ← 命中 |

修法：scrim 改挂撰写器专属的 `.write-box::before`（`position: fixed; inset: 0; z-index: -1`）。
教训：**给伪元素找锚点前先确认这个类名只被一处使用**；通用名（`.send` / `.box` / `.container`）
必须加上足够的上文限定，否则伪元素会跑到别人的元素上去。

### 8.3 样式注入顺序

Element Plus 与各组件的 scoped 样式**晚于**全局样式注入（路由懒加载）。所以全局文件里
同特异性的规则`不一定`赢，典型症状是"颜色改了但圆角没改"。判断方法用 `--probe` 读
`getComputedStyle`，看到值没变就提权：

| 场景 | 做法 |
|---|---|
| 只改颜色/背景，值生效了 | 不用提权 |
| 值没生效（如 `.write-box` 的 8px 圆角） | 加 `!important`，或提高选择器特异性 |
| 组件内用了 `:deep()` 的规则 | 一律当成"更晚 + 更深"，直接 `!important` |

## 九、继续往下改的入口

| 目标 | 改哪里 |
|---|---|
| 某个页面配色不对 | 先看它用的是 `--el-*` 还是项目自有 `--*`，在令牌表里加一条，别在组件里写死颜色 |
| 某个浮层没玻璃 | 把选择器加进「玻璃层」那一组（iq 之下的 `.el-popper` 列表） |
| 想再加一个主题 | 复制 `html.dark` 那组变量，换 class 名即可，组件不需要动 |
