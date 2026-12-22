# GitHub Trending 中文站

一个追踪 GitHub Trending 的中文站点：每日抓取官方趋势榜，用机器翻译生成中文简介，并把每一次采集都存成可回溯的历史数据。

## 功能

- **日榜 / 周榜 / 月榜**：对应 GitHub Trending 的三个周期（日榜=当日、周榜=近 7 天、月榜=近 30 天）
- **语言筛选**：全部 / Python / TypeScript / JavaScript / Rust / Go / Java / C++，按钮与条目均使用 GitHub Linguist 官方配色
- **排序**：默认（榜单原名次）/ 总 Star / 新增 Star / 排名变动（仅日榜）
- **中文简介**：正文为中文译文，简介前的「译」角标可点击就地查看原文
- **历史归档**：顶部日期选择器可回看任意一天的历史快照，查看历史时顶部显示提示条并可一键回到最新
- **排名变动**：仅日榜、且默认排序/排名变动排序下显示，条目排名下方显示相对昨日的升降箭头与位数（▲N / ▼N / —），昨日未上榜的新项目不显示
- **上榜统计**：每条显示累计上榜天数（绿色徽标，仅日榜显示）
- **星标趋势**：条目右端迷你曲线，缺采样日用虚线连接，hover 显示日期与星数
- **深浅主题**：跟随系统，可手动切换并记忆偏好
- **状态可分享**：日期 / 周期 / 语言 / 排序会同步到 URL，刷新保留、链接可直接分享
- **长描述折叠**：描述超过三行自动截断，可点击「展开 / 收起」
- **SEO 与分享**：favicon、meta description、Open Graph / Twitter Card 元信息
- **页脚声明**：数据来源、机器翻译声明、RSS 与仓库链接

## 订阅

RSS 地址：<https://tombcato.github.io/GithubTrending/feed.xml>

- 每天一条，内容为当日榜单前 10 名（仓库链接、语言、星数、中文简介）
- 条目时间按快照日期生成，重复采集不会产生重复推送
- 最多保留最近 30 天

也可以把该 RSS 交给 RSS→邮件类平台（如 Buttondown、MailerLite）自动转成邮件订阅。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | Vite + React + TypeScript + Tailwind CSS（纯静态 SPA） |
| 抓取 | `fetch` + cheerio 解析 `github.com/trending` |
| 翻译 | Index-Translate（bilibili 免费 API，OpenAI 兼容），批量请求 + 逐条兜底 |
| 存储 | 仓库内 JSON 文件（`public/data/`），git 历史即归档 |
| 调度 | GitHub Actions cron，每 3 小时采集 + 构建 + 部署 |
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
pnpm test      # 运行单元测试（解析 / 统计 / RSS）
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
