# GitHub Trending 中文站 · 计划（永生版）

> 目标：做一个类似 [githubtrending.today](https://githubtrending.today/) 的中文站，核心差异化在于 **中文项目简介 + 语言筛选 + 历史归档**。
> 架构目标：**零续费、可迁移、可延续** —— 不依赖任何需要续费/维护的服务器，你消失后别人 fork 即可接手。

> **当前状态（2026-12-22）**：MVP 与第二阶段功能已全部上线（GitHub Actions 自动采集 + Pages 自动部署），P3 质量加固（请求缓存 / 采集重试与失败记录 / 时区口径 / 单元测试 / 文档一致性）已完成。

---

## 1. MVP 范围（已完成）

跑通一条完整链路：**采集 → 存储 → 中文翻译 → 展示**。

- ✅ 日榜 / 周榜 / 月榜
- ✅ 排序：默认（榜单原名次）/ 总 Star / 新增 Star
- ✅ 语言筛选榜（核心差异化，现有中文站 RepoWatch 缺失此功能）
- ✅ 中文项目简介（现有 GitHub Trending Daily 缺失此功能）
- ✅ 语言配色：筛选按钮与列表条目均使用 GitHub Linguist 官方配色
- ✅ 「译」角标：标出中文简介为机器翻译，点击可就地查看原文
- ✅ 深色 / 浅色主题切换（记忆用户偏好，跟随系统默认）
- ✅ 右上角 GitHub 仓库跳转按钮
- ✅ 定时自动采集，无需人工干预
- ✅ 历史数据从第一天开始积累（用于历史日期回看、星标趋势曲线、上榜天数与排名变动统计）

**不在 MVP 范围（第二阶段起）**：星标时序图、历史归档页、项目对比、增速榜、topic 榜、仓库详情页。

---

## 2. 架构总览（GitHub 全家桶）

**一个公开 GitHub 仓库 = 代码 + 数据 + 历史归档，三合一。**

- **前端**：纯静态 SPA，托管在 GitHub Pages（`*.github.io`，零成本、无需续费）。
- **采集**：GitHub Actions 定时任务（`schedule: cron` 每 3 小时）+ 推送代码到 `main` 时自动触发，抓取 trending → 翻译 → 写 JSON → 提交回仓库 → 自动重新构建并部署。
- **存储**：`public/data/` 目录下的 JSON 文件，直接提交进 git。**git 历史天然就是「历史归档」**，每个 fork 的人都带全量数据。
- **翻译**：Index-Translate 免费 API，结果随数据一起写进 git，API 将来消失历史翻译仍在。

> 关键洞察：**「采集 + 写数据」是唯一的长跑依赖点，用 GitHub Actions 免费解决它；数据放在 git 里，就同时实现了「可迁移」和「可延续」。**

---

## 3. 技术选型

| 层 | 选择 | 理由 | 备选 |
|---|---|---|---|
| 语言 / 运行时 | **TypeScript + Node 20+** | 采集与前端共享类型 | — |
| 前端框架 | **Vite + React + Tailwind**（纯静态 SPA） | 构建成静态文件，Pages 托管，运行时读 JSON | Astro / 纯 HTML+JS |
| 存储 | **git 仓库 + JSON 文件** | 历史即 git history，天然归档 + 可迁移 + 可 fork | — |
| 网页抓取 | **cheerio + 原生 fetch** | 轻量 HTML 解析，trending 为服务端渲染可直接抓 | puppeteer（太重） |
| 定时调度 | **GitHub Actions `schedule` cron** | 免费、无需服务器、公开仓库无限跑 | — |
| 中文翻译 | **Index-Translate（bilibili 免费 API）** | OpenAI 兼容、免费、中文质量高、支持术语硬约束 | DeepSeek / Qwen / 本地 vLLM |
| 托管 | **GitHub Pages** | 免费静态托管、`*.github.io` 零续费 | Cloudflare Pages |
| 图表 | **手写 SVG sparkline** | 轻，无需图表库 | ECharts |

### 翻译方案评估：Index-Translate

- **接口**：`https://index-translate.bilibili.com/v1`，OpenAI 兼容，模型 `Index-Translate-35B-A3B`（旗舰 35B-A3B MoE），免费、无需 API key。
- **能力**：覆盖 150 种语言，基于 Qwen3.5；支持术语强对照、免译词锁定、格式保护等指令遵循（instTrans）。
- **优势**：零成本、`openai` SDK 直接可用、中文翻译质量有 benchmark 背书（9B 模型 FLORES COMET22 0.8789）、可通过 glossary 保留技术术语英文。
- **注意**：① 免费公网 API 无 SLA/公开 rate limit，生产需降级；② 纯翻译模型，不做「提炼/点评」类编辑；③ 每日 ~25 条简介，用量极小。
- **兜底策略**：翻译层封装为可配置 `baseURL / model`，随时切 DeepSeek/OpenAI；**翻译结果随数据存进 git，API 故障时历史翻译永久留存**，新项目无翻译则回退英文。

---

## 4. 目录结构

```text
githubtrending/
├── .github/workflows/
│   ├── collect.yml              # 每 3 小时：采集 → 翻译 → 提交数据 → 构建 → 部署 Pages
│   └── notify.yml               # 每天北京时间 10:00：通过 Brevo 向订阅列表发送当日新上榜
│
├── scripts/
│   ├── collect.ts               # 采集核心逻辑（Actions 调用；也可本地 pnpm collect）
│   ├── translate.ts             # Index-Translate 批量翻译（含逐条兜底）
│   ├── digest.ts                # RSS / 邮件共用的数据读取、新上榜计算与摘要渲染
│   ├── feed.ts                  # 生成 RSS：feed.xml（日榜 Top 10）与 new-feed.xml（今日新上榜）
│   └── notify.ts                # 生成每日邮件（今日新上榜 + 日榜 Top 10）并通过 Brevo 发送
│
├── src/                         # Vite + React 前端源码
│   ├── main.tsx
│   ├── App.tsx                  # 头部（标题/主题/GitHub）、周期、排序、语言、列表、URL 状态同步
│   ├── index.css                # Tailwind 入口 + 主题底色
│   ├── components/
│   │   ├── RepoRow.tsx          # 单行：排名/排名变动/仓库名/中文简介/「译」角标/星数/上榜天数/曲线
│   │   ├── LanguageFilter.tsx   # 语言筛选条（带语言配色）
│   │   ├── Sparkline.tsx        # 星标趋势迷你曲线（缺采样日用虚线连接，hover 显示日期与星数）
│   │   └── SubscribeModal.tsx   # 订阅弹框：RSS 地址复制 + Brevo 邮件订阅表单
│   └── lib/
│       ├── langColors.ts        # GitHub Linguist 语言配色表（含哈希兜底）
│       ├── types.ts             # 共享类型
│       └── fetchData.ts         # 前端拉取 data/*.json（内存缓存 + 在途请求去重，失败自动清缓存）
│
├── tests/                       # 单元测试（node:test + tsx，pnpm test）
│   ├── parse.test.ts            # 解析 GitHub Trending HTML（日/周/月榜、空语言）
│   ├── stats.test.ts            # 上榜天数 / 连续天数 / 最高排名计算
│   ├── feed.test.ts             # RSS 生成（倒序、北京时区 pubDate、转义、幂等、30 天上限）
│   └── notify.test.ts           # 推送摘要（只含新上榜、译文回退、站点/退订链接）与 Brevo 发送
│
├── public/data/                 # ★ 数据库（git 追踪，随构建打包进 dist）
│   ├── repos.json               # 仓库元数据 + 中文翻译缓存
│   ├── index.json               # 已有快照日期索引（历史归档的入口）
│   ├── stats.json               # 由全部快照聚合：上榜天数 / 连续天数 / 最高排名
│   ├── snapshots/               # 每日榜单快照（历史归档）
│   │   └── 2026-12-13.json
│   └── stars.json               # 星标时序（曲线用）
│
├── index.html                   # 入口（含主题预置脚本，防深色闪白）
├── public/feed.xml              # RSS 产物：日榜 Top 10（每次采集后重新生成）
├── public/new-feed.xml          # RSS 产物：今日新上榜（当天无新上榜则不产生条目）
├── vite.config.ts               # base: "./" 以兼容 Pages 子路径
├── tailwind.config.js           # darkMode: "class"
├── postcss.config.js
├── tsconfig.json
├── package.json
└── pnpm-lock.yaml
```

> 数据放在 `public/data/`：开发时由 Vite 直接以 `/data/*.json` 提供；构建时原样进入 `dist/`，随 Pages 一起发布。每次 Actions 采集提交后会自动重新构建部署，因此数据更新与站点更新是同一个流程。

### 界面布局

页面从上到下依次为：

0. **右上角**：主题切换（深/浅）、订阅（弹框含 RSS 与 Brevo 邮件订阅）、GitHub 仓库跳转
1. **标题**：`GitHub Trending`（不带「中文榜」后缀）+ 日期选择器 + 采集时间
2. **历史提示条**（仅当选中的日期不是最新时出现）：`正在查看 YYYY-MM-DD 的历史快照` + 「回到最新」按钮（同时把语言筛选复位为全部）
3. **周期筛选**：日榜 / 日新榜 / 周榜 / 月榜（日新榜紧随日榜，作为只看今日新上榜项目的视图）
4. **排序**（在周期筛选的下方，独立一行）：默认排序 / 总 Star / 新增 Star / 排名变动（仅日榜显示）
5. **语言筛选**：全部 + 各语言，按钮前带语言色点
6. **榜单列表**：每行含排名（下方带相对昨日排名变动标签 ▲N / ▼N / —，新项目显示 `NEW`）、仓库名、中文简介、语言色点、总 Star、右上角本周期新增 Star（`+N`）、上榜天数（绿色徽标，仅日榜显示）、右端星标趋势曲线

> 三行控件（周期 / 排序 / 语言）之间的垂直间距统一为 8px。

> 周期按钮使用中性词「日榜 / 周榜 / 月榜」，避免历史日期下「今日」等相对时间词产生歧义；行内新增星数只显示 `+N` 并置于条目右上角，周期语义由按钮承接。日期下拉框中最新日期带「（最新）」标注。

> 排名变动仅对日榜展示，且只在默认排序 / 排名变动排序 / 日新榜下显示；按同一语言筛选对比严格的前一天快照计算：▲N 表示较昨日上升 N 位，▼N 表示下降 N 位，— 表示持平，昨日未上榜的新项目显示 `NEW`。按「排名变动」排序时升幅最大的在前，新项目排在最后。切到周榜/月榜时该排序按钮隐藏并回到默认排序。

> 「日新榜」位于周期筛选「日榜」之后，基于日榜只保留当前语言筛选下昨日榜单未出现、今日新进入的项目；缺少昨日快照时按钮禁用并提示，筛选后排名重新编号，状态同步到 URL（`new=1`），无结果时提示「今日暂无新上榜项目」。切到周榜/月榜时自动回到普通视图。

> 切换日期加载快照期间显示「加载中…」状态，列表半透明且不可点击，避免出现「新日期 + 旧榜单」的错位。

> 筛选状态（日期 / 周期（含日新榜）/ 语言 / 排序）会同步到 URL query（默认值不写入），刷新或分享链接可还原；长描述默认折叠为三行并可展开；折线图 hover 显示对应日期与星数；页面底部有数据来源与翻译声明页脚；`index.html` 含 favicon 与 Open Graph / Twitter Card 元信息。

> 中文简介前带「译」角标，点击可就地切换为该行原文（角标变为「原」），再点返回译文；原文本身是中文或未翻译的仓库不显示角标。

> 切换排序后，排名列按当前排序结果重新编号（「默认排序」时即 GitHub 原名次）。

> 日期选择器列出 `index.json` 中所有快照日期（倒序），选中即加载当天快照，实现「回看任意一天」。

---

## 5. 数据文件格式（替代数据库）

```text
data/repos.json                  # 仓库元数据 + 中文翻译缓存
{
  "owner/name": {
    "description": "原文简介（可能是中文/英文/其他语言）",
    "description_zh": "中文译文（原文已含中文或为空时为 null）",
    "language": "Rust",
    "homepage": "https://...",
    "stars": 15364
  }
}

data/snapshots/2026-12-14.json   # 当日榜单快照（历史归档）
{
  "captured_at": "2026-12-14T07:43:00Z",
  "lists": {
    "daily":   { "all": [...], "python": [...] },
    "weekly":  { "all": [...] },
    "monthly": { "all": [...] }
  }
}
# 每条：{ "rank": 1, "repo": "owner/name", "starsToday": 1598, "totalStars": 15364 }

data/stars.json                  # 星标时序（曲线用）
{
  "owner/name": [ { "date": "2026-12-14", "stars": 15364, "onList": true } ]
}

data/stats.json                  # 历史统计（每次采集后由全部快照重算）
{
  "owner/name": { "days": 3, "streak": 2, "bestRank": 1, "lastDate": "2026-12-14" }
}
# days=累计上榜天数（前端展示） streak=连续上榜天数 bestRank=历史最高排名（数值最小，留作扩展）
```

> 统计口径：以「每日 + 全语言」榜为准，同一日期多次采集算一天。

> 数据保留策略：`repos.json` / `stars.json` / `stats.json` 只保留最近 30 天快照中出现过的仓库（扫描全部周期与语言榜），每次采集后自动清理过期条目，使文件体积封顶、不随年份增长。超过 30 天的历史快照中，未再出现的仓库不再显示简介与语言标签（排名、星数、曲线等仍在）。

> 日期口径：快照日期（文件名、`index.json`、`stats.json`）按**北京时间 UTC+8** 生成，RSS 的 `pubDate` 同步按 `+08:00` 换算。历史早期快照（12-13 ~ 12-22）为 UTC 口径，此后无缝衔接。**GitHub Trending 的「今日」按 UTC 日界统计**，因此北京时间凌晨时段（00:00–08:00）采集到的日榜为 UTC 前一天的榜单；页面页脚与日期选择器均有说明。

> 为什么不用 SQLite：数据量极小（每天约 40KB 纯文本），JSON + git 即可，且 git 直接带来「归档 + 可迁移 + 可 fork」。Drizzle/SQLite 在这里是多余复杂度。

---

## 6. 采集与翻译实现要点

1. **抓取**：`fetch("https://github.com/trending")`，用 `?since=weekly|monthly` 切周期、`/trending/{lang}` 切语言；cheerio 解析 `article.Box-row`。带 User-Agent、请求间隔。**单个榜单失败自动重试 3 次**（间隔 1s、2s），解析结果为空也视为失败；仍失败则记录到失败列表并 warn 跳过，循环结束后汇总告警。**若核心榜单「日榜全语言」抓取失败，直接抛错终止本次采集**，不写入不完整快照覆盖当天数据。**新增星数需同时匹配 `stars today` / `stars this week` / `stars this month` 三种文案**，否则周/月榜新增数为 0。
2. **翻译缓存**：`repos.json` 即缓存。首次见到某 repo 时，若 `description` 不含中文且无 `description_zh` → 调 Index-Translate 翻译并写入；仅当 `description` 变化时才重翻。**原文已含中文的仓库直接跳过翻译**（`description_zh` 置空，前端显示原文）。**描述变化但本次翻译失败时，`description_zh` 置空回退原文，不沿用旧译文**，避免中英不对应。
3. **翻译调用**（OpenAI 兼容，示例）：

```ts
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "https://index-translate.bilibili.com/v1",
  apiKey: "index", // 免费 API 可任意填写
});

// 批量翻译：把待翻译描述打包成 JSON 数组，一次请求翻多条
const descriptions = ["desc1", "desc2", "..."];
const res = await client.chat.completions.create({
  model: "Index-Translate-35B-A3B",
  temperature: 0,
  messages: [
    {
      role: "user",
      content:
        "将下面的开源项目简介逐条翻译为简洁中文，保留技术术语、专有名词与英文标识符。输出一个 JSON 数组，数组长度与输入条数完全一致，元素顺序与输入一致，每个元素是对应条目的中文译文。不要输出任何解释或额外文字。\n\n" +
        JSON.stringify(descriptions),
    },
  ],
});
const zh = JSON.parse(res.choices[0].message.content); // 解析失败则回退逐条翻译
```

4. **优雅降级**：翻译 API 不可用时，直接展示原文描述，站点仍可用。

### 采集工作流（GitHub Actions）

```
cron 触发（每 3 小时）
  → scripts/collect.ts 抓取 trending（3 周期 × N 语言）
  → 新 repo 调 Index-Translate 翻译 → 更新 repos.json
  → 追加 snapshots/{date}.json
  → 更新 stars.json
  → git commit + push 到 main
```

- 提交使用 `GITHUB_TOKEN`，push 到 `main`。
- 提交后同一工作流继续 `pnpm build` 并部署 Pages，**数据与站点在同一次运行内一起更新**（约 1~2 分钟内生效）。

### 每日邮件推送（可选，Brevo）

- 独立工作流 `.github/workflows/notify.yml`，每天北京时间 10:00（UTC 02:00）运行，也可手动触发（支持 `force` 忽略日期校验）。
- `scripts/notify.ts` 读取最新快照与前一日的日榜全语言榜，生成「今日新上榜（置顶高亮）+ 日榜 Top 10」的 HTML 邮件，末尾附站点主页链接与 Brevo `{{ unsubscribe }}` 退订链接，通过 Brevo 邮件营销 API 创建活动并发送到指定列表；0 新上榜时仍发送日榜，新上榜区显示「今日暂无新上榜项目」。
- `BREVO_API_KEY` / `BREVO_LIST_ID` / `BREVO_SENDER_EMAIL` / `BREVO_SENDER_NAME` 配置在 GitHub Secrets；未配置时只告警并跳过，不影响采集与部署。
- 最新快照不是北京时间当天时自动跳过，避免重复推送旧榜单；本地可用 `pnpm notify --dry-run` 预览、`pnpm notify --force` 实际测试发送。
- 网页右上角订阅图标打开订阅弹框：RSS 区提供「日榜 Top 10（feed.xml）」与「今日新上榜（new-feed.xml）」两个 feed 的复制/打开；邮件区提供「前往邮件订阅」按钮，在新窗口打开 Brevo 托管的注册表单（构建时通过 `VITE_BREVO_FORM_URL` 注入页面地址），订阅列表、双重确认与退订均由 Brevo 管理。

### 测试

- 运行 `pnpm test`（Node 内置 `node:test` + `tsx`），覆盖 `tests/` 下的解析（日/周/月榜、空语言）、统计（上榜天数 / 连续天数 / 最高排名）、RSS（倒序、北京时区 `pubDate`、XML 转义、重复生成幂等、30 天上限）。
- 为便于单测，采集脚本导出纯函数 `parseTrendingHtml` / `computeStatsFromSnapshots`，RSS 生成导出 `generateFeed(dataDir)`，脚本仅在直接执行时运行 `main()`。
- 前端 `fetchJSON` 对已拉取的 JSON 做内存缓存与在途请求去重，请求失败时清除缓存以便重试。

---

## 7. 部署方案（永生要点）

| 环节 | 做法 | 是否零续费 |
|---|---|---|
| 前端托管 | GitHub Pages（`*.github.io` 免费子域名） | ✅ |
| 定时采集 | GitHub Actions `schedule` cron | ✅ |
| 数据存储 | git 仓库 `public/data/` 目录 | ✅ |
| 翻译 | Index-Translate 免费 API + 结果落 git | ✅ |
| 自定义域名 | 可选；若追求绝对零成本，用 `*.github.io` | ⚠️ 域名每年需续费 |

**延续性说明**：仓库设为公开 + 开源协议（如 MIT）。任何人 `git clone` 即带全量数据与代码，可一键 fork 继续采集。即使你不再维护、GitHub 政策变动，数据与代码都以最通用的 git + JSON 形式存在，迁移成本趋近于零。

---

## 8. 阶段划分

| 阶段 | 状态 | 内容 |
|---|---|---|
| **MVP** | ✅ 已完成（已上线） | 采集器（Actions）+ git/JSON 存储 + 日/周/月榜 + 语言筛选（含语言配色）+ 排序（总 Star / 新增 Star / 排名变动）+ Index-Translate 中文描述 + 缓存 + 「译」角标 + 深浅主题 + GitHub 跳转 |
| **上线** | ✅ 已完成 | GitHub Pages + Actions 自动采集部署 + push 触发部署 |
| **第二阶段** | ✅ 已完成（待数据积累） | 历史归档页（日期选择器）+ 星标趋势曲线 + 上榜天数徽标 + 排名变动标签 + RSS 订阅（日榜一条） |
| **质量加固（P3）** | ✅ 已完成 | 前端请求缓存与去重 + 采集重试/失败记录/核心榜单失败中止 + 时区口径说明 + 单元测试 + 文档一致性 |
| **第三阶段（可选）** | 待定 | 项目对比、增速榜、topic 榜、仓库详情页、中文「今日研判」点评 |

> 第二阶段功能已全部实现，但「上榜天数 / 排名变动 / 曲线」的说服力取决于数据天数——上线后每天自动增长。

---

## 9. 上线待办（MVP → 公网）

1. `git init` + 首次提交（含 `public/data/` 已采集的初始数据）
2. 在 GitHub 新建公开仓库，push 到 `main`
3. 仓库 Settings → Pages → Source 选择 **GitHub Actions**
4. 手动跑一次 workflow（`workflow_dispatch`）验证：采集成功、数据有提交、Pages 部署成功
5. 把 [src/App.tsx](src/App.tsx) 顶部的 `REPO_URL` 改成真实仓库地址
6. 检查 Actions 里的 `TRANSLATE_*` secrets（不配置也能跑，会走默认免费 API）

> 上线后不再需要本地跑 `pnpm dev`，站点每 3 小时自动更新一次。
