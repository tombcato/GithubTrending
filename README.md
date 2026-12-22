# GitHub Trending 中文站

一个追踪 GitHub Trending 的中文站点：每日抓取官方趋势榜，用机器翻译生成中文简介，并把每一次采集都存成可回溯的历史数据。

## 功能

- **日榜 / 周榜 / 月榜**：对应 GitHub Trending 的三个周期（日榜=当日、周榜=近 7 天、月榜=近 30 天）
- **语言筛选**：全部 / Python / TypeScript / JavaScript / Rust / Go / Java / C++，按钮与条目均使用 GitHub Linguist 官方配色
- **排序**：默认（榜单原名次）/ 总 Star / 新增 Star / 排名变动（仅日榜）
- **中文简介**：正文为中文译文，简介前的「译」角标可点击就地查看原文
- **历史归档**：顶部日期选择器可回看任意一天的历史快照，查看历史时顶部显示提示条并可一键回到最新
- **排名变动**：仅日榜、且默认排序/排名变动排序/日新榜下显示，条目排名下方显示相对昨日的升降箭头与位数（▲N / ▼N / —），昨日未上榜的新项目显示 `NEW`；按排名变动排序时新项目排在最后
- **日新榜**：位于周期筛选「日榜」之后的独立视图，只保留昨日同语言榜单未出现、今日新进入的项目；缺少昨日快照时禁用并提示，可与语言筛选、排序叠加，状态同步到 URL（`new=1`）
- **上榜统计**：每条显示累计上榜天数（绿色徽标，仅日榜显示）
- **星标趋势**：条目右端迷你曲线，缺采样日用虚线连接，hover 显示日期与星数
- **深浅主题**：跟随系统，可手动切换并记忆偏好
- **状态可分享**：日期 / 周期（含日新榜）/ 语言 / 排序会同步到 URL，刷新保留、链接可直接分享
- **长描述折叠**：描述超过三行自动截断，可点击「展开 / 收起」
- **SEO 与分享**：favicon、meta description、Open Graph / Twitter Card 元信息
- **页脚声明**：数据来源、机器翻译声明、RSS 与仓库链接
- **订阅弹框**：右上角订阅图标，支持复制 RSS 地址与通过 Brevo 表单订阅邮件
- **邮件推送（可选）**：每天北京时间 10:00 通过 Brevo 向订阅列表发送「今日新上榜 + 日榜 Top 10」邮件

## 订阅

点击页面右上角订阅图标打开弹框：

- **RSS 订阅**：提供两个独立 feed，均最多保留最近 30 天，条目时间按快照日期生成、重复采集不会产生重复推送：
  - **日榜 Top 10**：<https://tombcato.github.io/GithubTrending/feed.xml>，每天一条，当日榜单前 10 名（仓库链接、语言、星数、中文简介）。
  - **今日新上榜**：<https://tombcato.github.io/GithubTrending/new-feed.xml>，每天一条，只含昨日日榜未出现、今日新进入的项目，链接直达站内日新榜视图；当天没有新上榜则不产生条目。
- **邮件订阅**：通过 Brevo 提供的订阅表单收集邮箱，每天北京时间 10:00 发送一封邮件，包含「今日新上榜」（置顶高亮）与「日榜 Top 10」两个区块，结尾附站点主页链接与退订入口；0 新上榜时仍会发送（显示「今日暂无新上榜项目」）。

### Brevo 配置

1. 注册 [Brevo](https://www.brevo.com/)，在 Contacts → Lists 创建订阅列表（免费档每天可发 300 封、可存 10 万联系人）。
2. 在 Senders & Domains 验证发件邮箱。
3. 在 Marketing → Forms 创建 `Full page/embedded` 注册表单，关联上面的列表并开启双重确认（Double opt-in），保存后从 Share/Embed 获取 **表单页面地址**。
4. 前端读取构建时环境变量 `VITE_BREVO_FORM_URL`：
   - 本地开发：在项目根目录创建 `.env.local`，写入 `VITE_BREVO_FORM_URL=https://...`
   - 线上：GitHub 仓库 Settings → Secrets and variables → Actions → **Variables** 添加同名变量，工作流构建时会注入
   - 未配置时弹框会显示「邮件订阅即将开放」，不影响 RSS 订阅
5. 在 GitHub 仓库 **Secrets** 添加邮件发送配置：
   - `BREVO_API_KEY`：Brevo API Key（Settings → SMTP & API → API keys）
   - `BREVO_LIST_ID`：订阅列表的数字 ID（Contacts → Lists 列表页 URL 中可见）
   - `BREVO_SENDER_EMAIL`：已验证的发件邮箱
   - `BREVO_SENDER_NAME`（可选）：发件人名称，默认「GitHub Trending 中文榜」

### 订阅列表管理

- 订阅者、退订与列表统计都在 Brevo 后台管理：Contacts → Lists 可查看/搜索/删除联系人、导出列表、查看新增与退订记录。
- 表单提交的邮箱会先收到 Brevo 的双重确认邮件，确认后才进入列表并收到推送。
- 邮件底部包含 Brevo 的 `{{ unsubscribe }}` 退订链接，退订后 Brevo 会自动将其移出可发送范围，无需手动维护。
- 免费档每天 300 封额度，订阅者超过 300 人时需要升级 Brevo 套餐或调整发送方式。

### 本地测试

```bash
pnpm notify --dry-run          # 只打印纯文本摘要，不发送
pnpm notify --dry-run --html   # 同时打印 HTML 邮件内容，检查排版
pnpm notify --force            # 忽略日期校验，按当前环境变量实际发送到列表
```

PowerShell 实际发送示例（建议先建一个测试列表，避免直接发给全部订阅者）：

```powershell
$env:BREVO_API_KEY="xkeysib-xxxx"; $env:BREVO_LIST_ID="3"; $env:BREVO_SENDER_EMAIL="you@example.com"; pnpm notify --force
```

邮件推送由 `.github/workflows/notify.yml` 独立执行，失败不影响采集与部署；若最新快照不是北京时间今天（当天采集失败）会自动跳过，可在 Actions 页面手动触发并勾选 `force` 测试。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | Vite + React + TypeScript + Tailwind CSS（纯静态 SPA） |
| 抓取 | `fetch` + cheerio 解析 `github.com/trending` |
| 翻译 | Index-Translate（bilibili 免费 API，OpenAI 兼容），批量请求 + 逐条兜底 |
| 存储 | 仓库内 JSON 文件（`public/data/`），git 历史即归档 |
| 调度 | GitHub Actions cron，每 3 小时采集 + 构建 + 部署 |
| 邮件 | Brevo（订阅表单 + 邮件营销 API） |
| 托管 | GitHub Pages |

## 本地开发

需要 Node 20+ 与 pnpm。

```bash
pnpm install
pnpm collect   # 抓取榜单并翻译（首次约 1~2 分钟）
pnpm dev       # 启动开发服务器，默认 http://localhost:5173
```

其他命令：

```bash
pnpm test      # 运行单元测试（解析 / 统计 / RSS / 邮件）
pnpm notify --dry-run  # 预览当日邮件文本，不实际发送
pnpm build     # 构建静态产物到 dist/
pnpm preview   # 预览构建结果
```

## 数据文件

```
public/data/
├── repos.json             # 仓库元数据 + 中文译文（兼作翻译缓存）
├── index.json             # 快照日期索引（历史归档入口）
├── stats.json             # 上榜天数 / 连续天数 / 最高排名（每次采集重算）
├── stars.json             # 星标时序读数（趋势曲线用）
└── snapshots/
    └── YYYY-MM-DD.json    # 每日榜单快照
```

同一仓库的简介只翻译一次：描述未变化则复用缓存，原文本身是中文时直接跳过翻译；描述变化但本次翻译失败时回退原文，不沿用旧译文。

日期口径：快照日期（文件名、`index.json`、`stats.json`、RSS `pubDate`）均按北京时间（UTC+8）归档。GitHub Trending 的「今日」按 UTC 日界统计，因此北京时间凌晨时段（00:00–08:00）采集到的日榜对应的是 UTC 前一天的榜单。

`repos.json`、`stars.json`、`stats.json` 只保留最近 30 天快照中出现过的仓库（按全部周期与语言榜统计），每次采集后自动清理过期条目，避免文件无限膨胀；超过 30 天的历史快照中，未再出现的仓库将不显示简介与语言标签。

## 部署

仓库已内置 `.github/workflows/collect.yml`，推送到 `main` 后：

1. Settings → Pages → Source 选择 **GitHub Actions**
2. 可选：在 Settings → Secrets 配置 `TRANSLATE_BASE_URL`、`TRANSLATE_API_KEY`、`TRANSLATE_MODEL` 覆盖默认翻译服务
3. 每 3 小时自动采集、提交数据、构建并部署；推送代码到 `main` 也会自动部署；也可在 Actions 页面手动触发

## 数据来源与声明

- 榜单数据抓取自 GitHub Trending 公开页面，仓库信息版权归各原作者所有。
- 中文简介由机器翻译（Index-Translate）生成，仅作阅读辅助，可能存在误差，请以仓库原文为准。
- 本项目仅做数据聚合与展示，与 GitHub 官方及任何上榜项目无隶属关系。

## 许可证

[MIT](LICENSE)
