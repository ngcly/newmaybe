# Cloudflare Workers / Pages 部署指南

项目为 **npm Monorepo**，7 个子应用共享同一个 Git 仓库，在 Cloudflare 上配置为 **7 个独立项目**，使用各自的构建命令与 Wrangler 配置，互相独立编译和部署。

---

## 部署参数一览

| 子域名                | Pages 项目名      | 根目录 (Root directory) | 构建命令 (Build command) | 部署命令 (Deploy command)                                | 输出目录 (Build output directory) | 框架预设 |
| :-------------------- | :---------------- | :---------------------- | :----------------------- | :------------------------------------------------------- | :-------------------------------- | :------- |
| `newmaybe.com`        | `newmaybe`        | `(留空 / Git 根目录)`   | `npm run build:main`     | `npx wrangler deploy --config apps/main/wrangler.toml`   | `apps/main/dist`                  | Astro    |
| `graph.newmaybe.com`  | `newmaybe-graph`  | `(留空 / Git 根目录)`   | `npm run build:graph`    | `npx wrangler deploy --config apps/graph/wrangler.toml`  | `apps/graph/dist`                 | Astro    |
| `ai.newmaybe.com`     | `newmaybe-ai`     | `(留空 / Git 根目录)`   | `npm run build:ai`       | `npx wrangler deploy --config apps/ai/wrangler.toml`     | `apps/ai/dist`                    | Vite     |
| `lab.newmaybe.com`    | `newmaybe-lab`    | `(留空 / Git 根目录)`   | `npm run build:lab`      | `npx wrangler deploy --config apps/lab/wrangler.toml`    | `apps/lab/dist`                   | Astro    |
| `studio.newmaybe.com` | `newmaybe-studio` | `(留空 / Git 根目录)`   | `npm run build:studio`   | `npx wrangler deploy --config apps/studio/wrangler.toml` | `apps/studio/dist`                | Vite     |
| `study.newmaybe.com`  | `newmaybe-study`  | `(留空 / Git 根目录)`   | `npm run build:study`    | `npx wrangler deploy --config apps/study/wrangler.toml`  | `apps/study/dist`                 | Vite     |
| `club.newmaybe.com`   | `newmaybe-club`   | `(留空 / Git 根目录)`   | `npm run build:club`     | `npx wrangler deploy --config apps/club/wrangler.toml`   | `apps/club/dist`                  | Vite     |

> `ai` / `studio` / `study` / `club` 是 React + Vite 应用，框架预设选 **Vite**；`main` / `graph` / `lab` 选 **Astro**。

Club 文章地址使用 `/articles/:id`，不兼容旧 Hash 路由。部署必须使用 `apps/club/wrangler.toml`：`ASSETS` 静态资源绑定提供应用入口，`run_worker_first` 将 `/articles`、`/articles/*`、`/api/*` 交给 Worker。文章直达响应包含独立标题、摘要、canonical、Open Graph / Twitter 元信息和可读正文；不存在的文章返回 HTTP 404，数据库读取异常返回 503。Vite 本地预览只能验证客户端路由，线上部署还需运行完整 smoke 检查服务端文章响应。作者管理需要下面的 `0003` 迁移。

“一期一文”使用独立 HTML：`/featured` 是本期入口，`/featured/archive` 是目录，`/featured/:slug` 是永久作品地址。按 [精选交付与发布说明](apps/club/featured/README.md) 将作品放入 `apps/club/featured/issues/<slug>/` 并维护 `catalog.json`，再执行原有 `npm run build:club` 与 Worker 部署。`run_worker_first` 还必须包含 `/featured` 和 `/featured/*`。构建自动生成目录、元信息和公共导航，只打包 published 作品。`publishedAt` 不是定时发布开关；草稿与未知期号返回 404。已收录主站公开作品《记忆里的雨巷》（`/featured/issue-001`）与当前本期《那年，那人，那条路》（`/featured/issue-002`）。每期不新增数据库结构。社区投稿精选及其资源会检查 D1 原文的公开状态，撤稿后返回 404；主站文章精选使用 `sourcePost`，构建时检查原文已公开，无需 D1。主站原文撤下时须同步更新精选清单并重新部署。静态目录卡片在下次部署时调整。

`club` 的 D1 数据库需要先初始化基础表，再应用版本化迁移。**新库和现有旧库都执行下面两步，然后再部署 Worker**：

```bash
npx wrangler d1 execute newmaybe-club-db --remote --config apps/club/wrangler.toml --file=apps/club/schema.sql
npx wrangler d1 migrations apply newmaybe-club-db --remote --config apps/club/wrangler.toml
```

`schema.sql` 是基础表结构；后续字段变更放在 `apps/club/migrations/`。`0001_comment_replies.sql` 为已有 `comments` 表增加回复字段，不删除文章或评论。Wrangler 记录已应用的迁移，后续部署可重复运行上述命令；不要单独重复执行迁移 SQL。`0002_unique_likes.sql` 增加文章和评论共鸣去重表及计数触发器，保留已有计数；必须在发布本次 Worker 前应用。共鸣按 Cloudflare 来源 IP 的 SHA-256 摘要去重，同一共享出口的访客会共用一次共鸣额度，本地缺少来源头时也共用额度。迁移机制见 [Cloudflare D1 文档](https://developers.cloudflare.com/d1/reference/migrations/)。本地联调将 `--remote` 换成 `--local`。

`0003_author_workspace.sql` 新增作者、验证码、会话、私有文稿、投稿快照及 `published_articles` 公开视图；`0004_performance_indexes.sql` 补齐公开视图、会话与列表排序索引。**上线前需先应用全部迁移**；此前已经执行 `0001`–`0003` 仍需执行 migrations apply。旧匿名记录保留在数据库，但不提供认领或兼容展示，未关联作者文稿的旧文章不再公开。

作者中心 `/me` 和审核后台 `/admin` 也必须经过 Worker（`run_worker_first` 需同时包含 `/me/*` 与 `/admin/*`）。部署前需配置 `AUTH_SECRET`、`GMAIL_CLIENT_ID`、`GMAIL_CLIENT_SECRET`、`GMAIL_REFRESH_TOKEN` 四项 Worker secrets；建议将 `CLUB_ADMIN_EMAILS` 作为敏感环境变量管理，并可选配置 `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` 为登录验证码接口开启人机验证。配置方法、Google 授权注意事项和验收流程见 [作者管理与 Gmail 登录配置](apps/club/AUTHOR-WORKSPACE.md)。没有凭据时邮件发送返回未配置错误，不能完成登录。

如果数据库此前已手工添加 `reply_to_id` / `reply_to_author`，需要先核对表结构和迁移记录，不能再次执行同名 `ALTER TABLE`；上述升级路径面向尚未添加回复字段的旧库。

写入限额使用 `write_limits` 表，按 Cloudflare 提供的访问来源计算，公开互动按来源每小时最多评论 20 条、点赞 60 次；登录作者每小时最多新建 30 篇草稿、提交审核 10 次。

---

## 创建 Workers 项目

本表的 `wrangler deploy` 命令及 `[assets]` 配置使用 Workers Static Assets。选择 Workers Git 构建时使用构建命令和部署命令；选择 Pages 时仅指定输出目录，不能把 Worker 入口及绑定视为 Pages Function。AI 和 Club 应用必须使用 Worker 配置部署。

## 创建项目（通用步骤）

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 进入 **Workers & Pages** → **Create** → **Pages** (或 **Workers**) 标签页。
3. 点击 **Connect to Git**，授权并选择 `newmaybe` 仓库。
4. 填写构建与部署参数（见上表）：
   - **Root directory**（根目录）：**必须留空 (Git 仓库根目录)**。因为这是一个 npm Workspaces Monorepo，必须在整个仓库的根目录下进行依赖安装（`npm install`），以便软链接本地的 `@newmaybe/content`、`@newmaybe/shared-styles` 和 `@newmaybe/ai-client`。
   - **Build command**（构建命令）：`npm run build:xxx` (例如 `npm run build:main`)
   - **Deploy command**（部署命令）：`npx wrangler deploy --config apps/xxx/wrangler.toml` (例如 `npx wrangler deploy --config apps/graph/wrangler.toml`)
   - **Build output directory**（构建输出目录）：`apps/xxx/dist` (例如 `apps/main/dist`)
   - **Framework preset**：Astro 或 Vite（见上表）
5. 点击 **Save and Deploy**，等待首次构建完成。

---

## 绑定自定义域名

每个 Pages 项目构建成功后：

1. 进入该项目 → **Custom domains** 标签页。
2. 点击 **Set up a custom domain**，输入对应子域名。
3. Cloudflare 自动配置 DNS 解析并签发 SSL 证书（域名需托管在 Cloudflare）。

---

## AI 子域特别配置（`newmaybe-ai`）

免费体验模式通过 `apps/ai/src/worker.ts` 调用 Workers AI。以下绑定已经声明在
`apps/ai/wrangler.toml` 中：

- `AI`：Workers AI binding
- `RATE_LIMITER`：每个客户端每分钟最多 6 次请求
- `BURST_LIMITER`：每个 Cloudflare 边缘位置每分钟最多 30 次免费请求

使用表格中的 Wrangler 部署命令时会按配置创建绑定。部署完成后可在
**Workers & Pages → newmaybe-ai → Bindings** 中确认；若在控制台手动修改绑定，需要重新部署。

### 模型回退策略

园丁、灵感笔记、Studio 灵感和 Study 点评共用 `apps/ai/src/inference.ts` 中的服务端配置。
主模型为 `@cf/google/gemma-4-26b-a4b-it`，备用为 `@cf/zai-org/glm-4.7-flash`。
两者均关闭思考输出，保留各调用模式的输出上限。首段正文前调用失败、空回复或等待 15 秒仍无正文时，
Worker 尝试一次备用模型。已输出正文后中断会提示重试，取消请求不会触发切换。
主备推理各自消耗 Cloudflare 额度。浏览器只对一次成功完成的免费问答扣一次本机次数。

### 园丁评测

在仓库根目录运行 `npm run eval:garden -w apps/ai` 离线检查题目路由、消息和评分规则。
CI 只运行离线检查。若要核对模型输出，在本地环境提供 `CLOUDFLARE_ACCOUNT_ID` 和具有 Workers AI
推理权限的 `CLOUDFLARE_API_TOKEN`，按需运行以下命令。

```bash
npm run eval:garden:live -w apps/ai -- primary
npm run eval:garden:live -w apps/ai -- fallback
```

每次只请求指定模型，使用八道固定的虚构题，每题最多生成 256 tokens。真实评测消耗 Workers AI 额度，
不读取访客会话或私人草稿。查看每道题的回答与人工复核要点，自动评分仅覆盖可核对的文字、数字和格式约束。

### 自定义 API 接入（读者自选）

用户可在 AI 页面控制面板填入自己的 API Key（支持 OpenAI / Gemini / DeepSeek / Kimi / 通义千问 / 硅基流动等）。配置保存在浏览器 `localStorage`，请求由浏览器直接发向 API 提供商，**不经过任何中转服务器**。

---

## 环境变量

在各 Pages 项目的 **Settings → Environment variables** 中配置：

| 变量名         | 值   | 适用项目 | 说明                                     |
| :------------- | :--- | :------- | :--------------------------------------- |
| `NODE_VERSION` | `22` | 全部     | 与本地 Node 版本一致，避免 Vite 编译异常 |

---

## 优化构建触发：避免全项目更新 (Build Watch Paths)

由于 7 个子应用共享同一个 Git 仓库，默认情况下您的任何一次 Git 提交都会触发这 7 个项目在 Cloudflare 上同时进行构建和部署。为了节省构建额度并加快部署速度，建议配置 **Build watch paths (构建监视路径)**，实现「仅在相关代码发生变更时才触发构建」。

### 配置方法

对于每个 Pages/Workers 项目，在 Cloudflare 控制台中进行如下配置：

1. 进入 Worker → **Settings (设置)** → **Build (构建)**，确认仓库为 `ngcly/newmaybe`、生产分支为 `main`、根目录为 `/`，并启用构建。
2. 找到 **Build watch paths (构建监视路径)** 区域，点击编辑。
3. 根据项目依赖，在 **Include paths (包含路径)** 中填写该项目自身及所依赖的公共包路径（每行一条）：

| 项目              | 推荐的包含路径 (Include paths)                                                                                     |
| :---------------- | :----------------------------------------------------------------------------------------------------------------- |
| `newmaybe`        | `apps/main/*`<br>`packages/content/*`<br>`packages/shared-styles/*`                                                |
| `newmaybe-graph`  | `apps/graph/*`<br>`packages/content/*`<br>`packages/shared-styles/*`                                               |
| `newmaybe-ai`     | `apps/ai/*`<br>`packages/ai-client/*`<br>`packages/content/*`<br>`packages/shared-styles/*`<br>`packages/ui/*`     |
| `newmaybe-lab`    | `apps/lab/*`<br>`packages/content/*`<br>`packages/shared-styles/*`                                                 |
| `newmaybe-studio` | `apps/studio/*`<br>`packages/ai-client/*`<br>`packages/content/*`<br>`packages/shared-styles/*`<br>`packages/ui/*` |
| `newmaybe-study`  | `apps/study/*`<br>`packages/ai-client/*`<br>`packages/shared-styles/*`                                             |
| `newmaybe-club`   | `apps/club/*`<br>`packages/content/*`<br>`packages/shared-styles/*`                                                |

所有项目还应包含根目录 `package.json`、`package-lock.json`、`scripts/*` 和 `packages/design-tokens/*` 的变更，避免依赖或共享设计 Token 更新未触发部署。

_注：Exclude paths (排除路径) 保持留空即可。配置完成后，当您提交代码时，Cloudflare 会先检查变动文件是否命中上述包含路径，若没有命中则会自动跳过（Skip）该项目的构建。_

---

## 为什么 Monorepo 能正常编译？

由于项目基于 **npm Workspaces** 构筑，当 Cloudflare Pages 把 **Root directory** 设为 `(留空 / Git 根目录)` 时，构建系统会在整个 Git 仓库根目录执行 `npm clean-install`。这会自动在根目录的 `node_modules/` 下为本地的 `@newmaybe/content`、`@newmaybe/shared-styles` 和 `@newmaybe/ai-client` 包生成软链接（Symlinks）。

当执行各子应用的构建命令（如 `npm run build:graph`，即 `npm run build -w apps/graph`）时，由于 Node.js 会自动往上回溯父级目录的 `node_modules`，各子应用便能够识别并加载所需的本地工作区包，实现零配置跨子域模块解析。

此外，由于构建工作在根目录下进行，Astro 在编译期执行 `glob({ base: '../../packages/content/posts' })` 回溯加载内容时也能正常向上回溯两级加载所有 Markdown 内容。

---

## 主站构建说明（`newmaybe-main`）

主站构建命令 `npm run build` 实际执行的是：

```
astro build && pagefind --site dist
```

`pagefind` 在 Astro 静态产物上建立全文搜索索引，生成 `/pagefind/` 目录。Cloudflare Pages 会将其与其余静态资产一起发布。若构建日志中出现 `pagefind` 相关错误，检查 `pagefind` 是否在 `apps/main/package.json` 中列为 devDependency。

## 全站共用字体（`/fonts/v1/`）

七个站点的字体统一由主站发布在 `https://newmaybe.com/fonts/v1/`：所有站点引用核心样式表 `fonts.css`（Noto Serif SC 300–700、Cormorant），林下书房额外按需引用 `fonts-study.css`（马善政与古籍补字子集），不再各自打包，也不再使用 Google Fonts。主站与子域名同属 `newmaybe.com`，浏览器对同一网址的缓存在各子域名之间共用。

- 主站 `dev` / `build` 前自动运行 `scripts/build-shared-fonts.ts`，从 Fontsource 生成 `apps/main/public/fonts/v1/`（已加入 `.gitignore`）：中文按字符切片，页面只下载用到的部分；只发布 woff2，文件名带内容哈希。
- `apps/main/public/_headers` 为字体文件设置 `Access-Control-Allow-Origin: *` 与一年 `immutable` 缓存；`fonts.css` 缓存一小时。缺少跨域头时，所有子站都会退回系统字体。
- **部署顺序**：字体有改动（换字体、增删字重、升级 Fontsource）时，在 `packages/shared-styles/fonts.js` 中把 `FONT_VERSION` 改为新版本，并把旧版本号加入 `PREVIOUS_FONT_VERSIONS`，**先部署主站，再部署其他站点**。字体目录是构建时生成的，主站只发布这两处列出的版本：旧版本保留一份指向新版字体文件的 `fonts.css`，尚未重新部署的子站（以及 Study 离线缓存的页面）不会因 404 退回系统字体；所有站点都部署新版本后，下一次发布时清空 `PREVIOUS_FONT_VERSIONS`。子站的完整 smoke 检查会请求线上主站的 `fonts.css`，主站未部署时会失败。只新增字体面、不改动已有文件时（例如补字字体）不必改版本，重新部署主站即可。
- **补字字体**：Study 文本里 Fontsource 切片没有的生僻字（扩展 A–H，以及文本整理时从 `<部件>` 占位、私用区字和乱码还原出的基本区字）由 `packages/shared-styles/rare-glyphs/` 的子集提供：字形优先取 Noto Serif SC 完整版（OFL），其余取 Jigmo（CC0）。子集文件已提交到仓库，构建时并入 `fonts.css`，以 `unicode-range` 归入 Noto Serif SC 字族，只有用到这些字的页面才下载。文本新增生僻字后运行 `npm run fonts:rare` 重新生成；`npm test` 会检查覆盖。生成需要 Python fontTools（`pip3 install fonttools brotli`），以及下载到 `node_modules/.cache/rare-glyph-sources/` 的源字体（地址见 `scripts/build-rare-glyphs.ts`，Jigmo 需解压）。
- 本地开发：子站引用 `http://localhost:4321/fonts/v1/fonts.css`，需要同时运行 `npm run dev:main`；未运行时页面退回系统字体，功能不受影响。
- 构建时可设置 `NEWMAYBE_FONTS_ORIGIN` 改变子站引用的主站地址（CI 的浏览器测试设为 `http://127.0.0.1:4401`）；线上构建不要设置。
- Club「一期一文」精选作品仍使用 `scripts/club-featured.ts` 生成的独立字体目录，不受影响。

## 免费 AI 防滥用配置（发布前必须完成）

1. 在 Cloudflare Turnstile 创建 widget，允许 `ai.newmaybe.com`、`studio.newmaybe.com`、`study.newmaybe.com`；本地联调时另加 localhost。
2. 用 `npx wrangler secret put TURNSTILE_SITE_KEY --config apps/ai/wrangler.toml` 输入站点公钥。公钥对浏览器可见，使用 Worker 加密绑定可在后续 Git 部署中保留它。
3. 用 `npx wrangler secret put TURNSTILE_SECRET_KEY --config apps/ai/wrangler.toml` 输入配对的私钥。不要把私钥写入仓库、构建变量或前端。
4. 同时发布 AI、Studio、Study：三个前端从 `/api/security` 获取公开配置，验证通过后发送一次性令牌。服务端校验令牌、来源主机和 `free_ai` action。配置缺失时免费端点返回 503；自带密钥直连不受影响。

`ALLOW_LOCAL_TESTS=true` 只对运行在 localhost/127.0.0.1 的 Worker 生效，线上主机不能以此关闭验证。CORS 不是身份验证，IP/突发限流也不是严格全球额度：[Cloudflare 限流语义](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)。令牌由服务端校验且单次使用：[Turnstile 验证](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)。

## 构建与部署后检查

GitHub CI 与 Cloudflare Workers Builds 分别运行。对命中监视路径的 `main` 推送，在提交的 Checks 下逐个核对 `Workers Builds: <Worker 名>`，然后检查实际域名和新版资源。AI 还要确认 `/api/security` 返回 200，且 Studio 和 Study 能跨域读取。

若只有 CI 记录，先比对推送涉及的文件与监视路径。若路径命中但连续没有构建，记录原有命令、预览、缓存、构建变量和路径，确认仍能访问仓库，再重新连接受影响 Worker 的 Git 存储库。按上表恢复构建和部署命令，预览命令使用 `npx wrangler versions upload --config apps/<应用名>/wrangler.toml`。恢复监视路径时移除默认的 `*`，用一次命中路径的真实推送验证。手动发布只用于恢复服务。

CI 根据工作区声明的依赖计算传递影响范围；根脚本、锁文件、测试或 CI 变更触发全部应用。每个受影响应用执行类型检查、构建、JS 预算、浏览器回归，并复用 npm/Vite/Astro 缓存。设计 Token 的生成结果也受 CI 校验。

`npm run smoke -- main https://newmaybe.com` 可验证页面和静态资产。`.github/workflows/deployment-smoke.yml` 在 GitHub 收到成功的 deployment_status 事件时运行；部署 environment 需为应用名（main/graph/ai/lab/studio/study/club），environment_url 需为实际 URL。若 Cloudflare 项目不回传此事件，可在 Actions 中手动运行 Deployment smoke，或在外部部署流水线成功后调用同一脚本。检查不会调用模型或写入用户数据。Club 默认还校验分页摘要 API，以识别遗漏 Worker 的静态部署；本地仅检查构建产物时可追加 `--static-only`，线上部署验证不要使用此选项。
