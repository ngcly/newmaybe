# newmaybe

个人写作站点与数字花园中枢，记录随笔、观察、拾遗与正在生长的念头。

网址：[newmaybe.com](https://newmaybe.com)

---

## 核心理念

- **留白与专注**：主站无算法推荐和评论区，让阅读回归文字本身；文友雅集提供公开投稿与评论。
- **隐私优先**：无 Google Analytics 等行为追踪；草稿与阅读进度保存在本地；文友雅集发布的文章和评论存入 Cloudflare D1，并向所有访客公开。免费 AI 会将输入发送至 Workers AI，并使用 Cloudflare Turnstile 防滥用；自带密钥模式直连所选提供商。
- **极简高性能**：主站零客户端 JS 框架，所有字体自托管（无外部字体请求），Astro SSG + Cloudflare CDN。
- **纸墨美学**：东方「纸底墨色」视觉调性，赭石点缀，自适应暗黑模式，无主题切换闪烁。

---

## Monorepo 架构

项目采用 **npm Workspaces** 架构，7 个子应用共享内容、样式与 AI 客户端能力，分别部署到不同子域。

```
newmaybe/
├── apps/
│   ├── main/        # newmaybe.com        — 主站（写作、花园、念头、拾遗）
│   ├── graph/       # graph.newmaybe.com  — 知识关系网络可视化
│   ├── ai/          # ai.newmaybe.com     — RAG 智能园丁对话
│   ├── lab/         # lab.newmaybe.com    — 感官艺术与交互实验
│   ├── studio/      # studio.newmaybe.com — 海报生成与创意工坊
│   ├── club/        # club.newmaybe.com   — 文友雅集（公开文章、点赞与评论）
│   └── study/       # study.newmaybe.com  — 林下书房、阅读路径与写作练习
├── packages/
│   ├── content/        # 统一内容数据库（Markdown + Zod schemas）
│   ├── design-tokens/  # TypeScript 设计 Token 单一源，生成 CSS
│   ├── shared-styles/  # 全局样式与 Token 兼容入口（7 个子应用共用）
│   └── ai-client/      # Studio / Study / AI 共用的 AI 请求与流式响应客户端
└── scripts/
    ├── new.ts          # 内容创建 CLI
    └── audit-posts.ts  # 文章质量审计
```

### 子域名一览

| 子域名                | 功能                                 | 技术栈                 | 本地端口 |
| :-------------------- | :----------------------------------- | :--------------------- | :------- |
| `newmaybe.com`        | 主站（文字、花园、念头、拾遗、作品） | Astro 7 + Vanilla CSS  | `4321`   |
| `graph.newmaybe.com`  | 知识网络力导向图谱（D3.js）          | Astro 7 + D3.js        | `4322`   |
| `ai.newmaybe.com`     | 基于 RAG 的 AI 智能园丁对话          | React 19 + Workers AI  | `4324`   |
| `lab.newmaybe.com`    | 感官艺术与 Canvas 物理交互实验       | Astro 7 + Canvas       | `4325`   |
| `studio.newmaybe.com` | Canvas 海报生成与品牌资产工坊        | React 19 + Tailwind v4 | `4326`   |
| `study.newmaybe.com`  | 林下书房、古籍阅读、学习路径与练习   | React 19 + Tailwind v4 | `4327`   |
| `club.newmaybe.com`   | 文友雅集、公开文章与评论             | React 19 + Tailwind v4 | `4328`   |

### 共享内容库 (`packages/content`)

各子应用通过 Astro Content Layer API 直接读取 `packages/content`，实现单一数据源：

| 集合         | 内容类型                                      |
| :----------- | :-------------------------------------------- |
| `posts/`     | 文字：随笔、诗歌、散文、小说                  |
| `fragments/` | 念头：轻量日常碎片（情绪、地点、时间）        |
| `excerpts/`  | 拾遗：摘录与批注                              |
| `notes/`     | 笔记：支持 🌱 萌芽 / 🌿 成长 / 🌳 常青 三阶段 |
| `memories/`  | 记忆：长期沉淀的概念与认知                    |

所有集合支持 `connections` 字段（格式：`["notes/slug", "posts/slug"]`），在文章页生成"延伸阅读"关联。

---

## 本地开发

```bash
npm install          # 安装所有子应用依赖

# 一次性启动全部 7 个子应用（也可传子应用名按需启动，如 npm run dev -- main studio）
npm run dev

# 或单独启动某个子应用开发服务器
npm run dev:main     # http://localhost:4321
npm run dev:graph    # http://localhost:4322
npm run dev:ai       # http://localhost:4324
npm run dev:lab      # http://localhost:4325
npm run dev:studio   # http://localhost:4326
npm run dev:study    # http://localhost:4327
npm run dev:club     # http://localhost:4328
```

本地开发模式下，各子应用的跨域链接会自动映射至对应的本地端口（由 `resolveSubdomain()` 处理）。

---

## 内容生产工作流

### 快速创建内容（推荐）

```bash
npm run new fragment              # 今日念头（零交互，自动日期文件名）
npm run new fragment morning      # 指定文件名关键词
npm run new note                  # 笔记（交互：标题 / slug / 成长阶段）
npm run new post                  # 文章（交互：标题 / slug / 简介 / 分类，默认 draft）
npm run new excerpt               # 拾遗（零交互）
```

创建后文件自动在 `$EDITOR` 中打开。

### 文章质量审计

```bash
npm run audit
```

扫描 `packages/content/posts/` 下所有文章，输出：

- 总字数、总阅读时间、年代与类别分布
- 逐篇检查：`readingTime` 是否偏差超 30%、`description` 长度、章节结构、首尾段节奏

---

## 构建

```bash
npm run build:main     # Astro 构建 + Pagefind 全文索引
npm run build:graph
npm run build:ai
npm run build:lab
npm run build:studio
npm run build:study
npm run build:club
npm run typecheck     # Astro 模板 + TypeScript
```

---

## 部署

项目部署在 **Cloudflare Pages / Workers**，7 个子应用各自对应一个独立项目，连接同一个 Git 仓库，并通过各自的构建命令与 `wrangler.toml` 配置独立发布。

详见 [DEPLOY.md](./DEPLOY.md)。

## 质量检查

```bash
npm run check
npm run typecheck
npm run typecheck:scripts
npm run tokens:check
npm test
npm run build
npm run budget
npx playwright install chromium
npm run test:e2e
```

浏览器测试使用生产构建、真实 Pagefind 索引与本地文本数据；AI 回复采用模拟响应，不消耗线上推理额度。无障碍门禁检查七个应用入口的 WCAG A/AA serious/critical 违规，JS gzip 预算位于 `scripts/check-budgets.ts`（不含字体、图片和 Pagefind 按需索引）。这不是完整人工无障碍认证或网络性能测试。
