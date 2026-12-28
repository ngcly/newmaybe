# newmaybe 多子域系统架构

> 面向开发者与 AI 的架构真理源（配合可视化全景图 [architecture.html](./architecture.html) 使用）。
> 约定：**实线 / `已上线`** 表示当前仓库真实能力；**虚线 / `未来方向`** 表示尚未落地或仅规划中的能力。

## 1. 设计原则

1. **分层解耦**：不同子域承担不同心智模式，彼此通过 `packages/*` 共享，禁止 `apps/*` 互相引用。
2. **内容为核心**：静态写作内容统一沉淀在 `packages/content`，以结构化 Markdown + Zod schema 流转。
3. **留白与呼吸**：每个系统保持克制与留白，让表达与思考自然生长。
4. **演化优先**：内容持续进化，不追求一次完美；版本可追溯，升级走单向迁移不做双版本兼容。
5. **用户心智模式分离**：浏览（Explore）、使用（Use）、实验（Experiment）、共读（Gather）自由切换，互不打扰。

## 2. 域名体系（Domain System）

| 子域                                   | 应用路径      | 分层与定位                                                          | 技术栈                                                 | 状态     |
| -------------------------------------- | ------------- | ------------------------------------------------------------------- | ------------------------------------------------------ | -------- |
| `newmaybe.com`                         | `apps/main`   | 表达层（文章、笔记、碎片、拾遗、记忆、全站共享字体与 RAG 语料发布） | Astro 7 SSG · Vanilla CSS · Pagefind · Satori          | 已上线   |
| `graph.newmaybe.com`                   | `apps/graph`  | 知识图谱层（双链网络可视化、关联洞察、思维沙盒）                    | Astro 7 SSG · D3.js                                    | 已上线   |
| `ai.newmaybe.com`                      | `apps/ai`     | 智能层（花园 RAG 问答、灵感捕获、自我对撞）                         | React 19 · Vite 8 · Tailwind v4 · Workers AI / BYO Key | 已上线   |
| `lab.newmaybe.com`                     | `apps/lab`    | 实验层（白噪音、流墨、浮诗、禅意写作等交互实验）                    | Astro 7 SSG · Canvas / Web Audio                       | 已上线   |
| `studio.newmaybe.com`                  | `apps/studio` | 创作层（海报、念头/拾遗卡片、中英混排、命题灵感、素材库）           | React 19 · Vite 8 · Tailwind v4 · HTML5 Canvas         | 已上线   |
| `study.newmaybe.com`                   | `apps/study`  | 书房层（古典诗文库、阅读进度、仿写练笔、生僻字子集）                | React 19 · Vite 8 · Tailwind v4 · PWA                  | 已上线   |
| `club.newmaybe.com`                    | `apps/club`   | 雅集层（文友阅读社区、邮箱登录作者空间、投稿审核、一期一文特刊）    | React 19 · Vite 8 · Tailwind v4 · Worker + D1          | 已上线   |
| `play` / `doc` / `api` `.newmaybe.com` | —             | 未来扩展子域（互动游乐、开放文档、公开接口）                        | —                                                      | 未来方向 |

## 3. 系统拓扑与依赖边界

```mermaid
flowchart TB
  subgraph Domains["域名应用层（apps/* 彼此隔离）"]
    MAIN["apps/main · 表达层"]
    GRAPH["apps/graph · 图谱层"]
    AI["apps/ai · 智能层"]
    LAB["apps/lab · 实验层"]
    STUDIO["apps/studio · 创作层"]
    STUDY["apps/study · 书房层"]
    CLUB["apps/club · 雅集层 + 一期一文"]
    FUTURE["play / doc / api（未来方向）"]
  end

  subgraph Packages["共享工程底座（packages/*）"]
    CONTENT["@newmaybe/content\n5 类 Markdown + Zod"]
    TOKENS["@newmaybe/design-tokens\n色彩 / 字号 / 圆角 / 主题引导"]
    STYLES["@newmaybe/shared-styles\n令牌入口 / 品牌标 / 共享字体插件"]
    AICLIENT["@newmaybe/ai-client\n统一 AI 传输层"]
    UI["@newmaybe/ui\n共享 React 基础组件"]
  end

  subgraph Infra["数据与运行服务"]
    FONTS["主站托管共享字体 /fonts/v1/\n+ Pagefind 搜索 + all-content.json"]
    D1["Cloudflare D1\n(Club 稿件 / 审核 / 评论 / 点赞)"]
    WAI["Workers AI / BYO LLM API"]
    PLANNED["统一 Auth / 通知 / 分析 / KV·R2（未来方向）"]
  end

  MAIN & GRAPH & AI & STUDIO & CLUB --> CONTENT
  MAIN & GRAPH & AI & LAB & STUDIO & STUDY & CLUB --> TOKENS
  MAIN & GRAPH & AI & LAB & STUDIO & STUDY & CLUB --> STYLES
  AI & STUDIO & STUDY --> AICLIENT
  AI & CLUB & STUDIO & STUDY --> UI

  MAIN --> FONTS
  AI -. 读取语料 .-> FONTS
  AI --> WAI
  CLUB --> D1
  CLUB -. 构建期校验 sourcePost .-> CONTENT

  style FUTURE stroke-dasharray: 5 5
  style PLANNED stroke-dasharray: 5 5
```

## 4. 内容模型与公共服务

### 内容类型

- **静态内容仓库（Git + `packages/content`）**：`posts`（文章）、`notes`（笔记：`sprout / bud / evergreen`）、`fragments`（碎片）、`excerpts`（拾遗）、`memories`（记忆），统一通过 `connections`（`"collection/slug"`）建立跨集合关联。
- **社区动态内容（`apps/club` + D1）**：作者私有草稿、审核快照与公开投影 `published_articles` 严格隔离；独立特刊 **一期一文**（`apps/club/featured/`）在 React 之外独立构建，由 Worker 拦截校验。

### 公共服务状态

- **已上线**：主站全站共享字体（`scripts/build-shared-fonts.ts`）、主站 Pagefind 中文搜索、跨域主题 Cookie 同步、`club` 专属邮箱 OTP 认证（Gmail API）与评论/点赞/审核流。
- **未来方向**：跨全站统一身份系统（SSO）、统一通知系统、跨站行为分析、Cloudflare KV / R2 资产缓存层。

## 5. 内容流转流程与规则

```mermaid
flowchart LR
  S1["1. 捕获\n灵感 / 对话 / 摘录"] --> S2["2. 记录\npackages/content"]
  S2 --> S3["3. 演化\n草稿 / 双链连接"]
  S3 --> S4["4. 表达\nnewmaybe.com"]
  S4 --> S5["5. 增强\nai.newmaybe.com"]
  S5 --> S6["6. 沉淀\nMemory 长期资产"]
  S6 --> S7["7. 连接\ngraph.newmaybe.com"]
  S7 --> S8["8. 扩展\nstudio / study / club / lab"]
```

**8 条流转规则**：1. 先记录，后整理 · 2. 永远允许未完成（`draft: true`） · 3. 链接优于分类（`connections` 优先） · 4. 表达与工具分离 · 5. 版本即历史（Git 与稿件版本） · 6. 沉淀需要时间 · 7. 跨域不破坏语境 · 8. 用户心智模式优先。

## 6. 技术栈与部署

- **前端**：Astro 7 + Vanilla CSS（`main / graph / lab`）；React 19 + Vite 8 + Tailwind v4（`ai / studio / study / club`）；全仓 TypeScript strict。
- **部署与边缘**：全 7 站统一部署于 **Cloudflare Workers with Static Assets**（统一安全 `_headers` 与 gzip 产物预算 `scripts/check-budgets.ts`）；`ai` 挂载 Workers AI 与 Rate Limiting，`club` 挂载 D1 并启用 `run_worker_first`。
- **质量与防腐蚀**：ESLint（`--max-warnings 0`）、Prettier、Knip、`npm run tokens:check`、`npm run check:arch`、Vitest 单测与 Playwright E2E。
