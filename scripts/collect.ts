import { load } from "cheerio";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { translateBatch } from "./translate";
import { writeFeeds } from "./feed";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "public", "data");
const SNAPSHOT_DIR = join(DATA_DIR, "snapshots");

type Period = "daily" | "weekly" | "monthly";

const PERIODS: Period[] = ["daily", "weekly", "monthly"];
// GitHub trending 支持的常用语言；"all" 表示全语言榜
const LANGUAGES = ["all", "python", "typescript", "javascript", "rust", "go", "java", "cpp"];
// repos / stars / stats 只保留最近 N 天快照中出现过的仓库，避免数据无限膨胀
const RETENTION_DAYS = 30;

interface ParsedRepo {
  repo: string;
  description: string;
  language: string | null;
  starsToday: number;
  totalStars: number;
}

interface RepoMeta {
  description: string;
  description_zh: string | null;
  language: string | null;
  homepage: string | null;
  stars: number;
}

interface SnapshotItem {
  rank: number;
  repo: string;
  starsToday: number;
  totalStars: number;
}

export interface Snapshot {
  captured_at: string;
  lists: Record<Period, Record<string, SnapshotItem[]>>;
}

interface StarReading {
  date: string;
  stars: number;
  onList: boolean;
}

function parseNumber(s: string): number {
  const n = parseInt(s.replace(/[^\d]/g, ""), 10);
  return Number.isNaN(n) ? 0 : n;
}

// 判断描述是否已包含中文（含中文则无需翻译）
function containsChinese(s: string): boolean {
  return /[\u4e00-\u9fff]/.test(s);
}

// 解析 GitHub Trending 页面 HTML（抽成纯函数，便于单元测试）
export function parseTrendingHtml(html: string): ParsedRepo[] {
  const $ = load(html);
  const out: ParsedRepo[] = [];

  $("article.Box-row").each((_, el) => {
    const $el = $(el);
    const href = $el.find("h2 a").attr("href") ?? "";
    const repo = href.replace(/^\//, "").replace(/\/$/, "");
    if (!repo || !repo.includes("/")) return;

    const description = $el.find("p").first().text().trim();
    const lang = $el.find("[itemprop='programmingLanguage']").text().trim() || null;
    const totalStarsText = $el.find("a[href$='/stargazers']").first().text().trim();
    const totalStars = parseNumber(totalStarsText);

    // 日榜为 "N stars today"，周/月榜为 "N stars this week / this month"
    const m = $el.text().match(/([\d,]+)\s*stars?\s+(?:today|this\s+week|this\s+month)/i);
    const starsToday = m ? parseNumber(m[1]) : 0;

    out.push({ repo, description, language: lang, starsToday, totalStars });
  });

  return out;
}

const SCRAPE_RETRIES = 3;

async function scrapeTrending(period: Period, language: string): Promise<ParsedRepo[]> {
  const langPath = language === "all" ? "" : `/${language}`;
  const qs = period === "daily" ? "" : `?since=${period}`;
  const url = `https://github.com/trending${langPath}${qs}`;

  let lastErr: unknown;
  for (let attempt = 1; attempt <= SCRAPE_RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "github-trending-zh/0.1",
          Accept: "text/html",
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching ${url}`);
      }
      const out = parseTrendingHtml(await res.text());
      if (out.length === 0) {
        throw new Error(`no items parsed from ${url}`);
      }
      return out;
    } catch (e) {
      lastErr = e;
      if (attempt < SCRAPE_RETRIES) {
        // 失败后等待再重试：第 1 次失败等 1s，第 2 次等 2s
        await sleep(attempt * 1000);
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

function readJSON<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function writeJSON(path: string, data: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2), "utf-8");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface RepoStat {
  days: number; // 累计上榜天数
  streak: number; // 截至最新快照的连续上榜天数
  bestRank: number; // 历史最高排名（数值最小）
  lastDate: string; // 最近一次上榜日期
}

function shiftDate(date: string, delta: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

// 由快照集合统计「上榜天数 / 连续天数 / 最高排名」（以每日全语言榜为准，便于单测）
export function computeStatsFromSnapshots(
  snapshots: Record<string, Snapshot>
): Record<string, RepoStat> {
  const dates = Object.keys(snapshots).sort();

  const byRepo = new Map<string, { dates: Set<string>; bestRank: number }>();
  for (const date of dates) {
    const snap = snapshots[date];
    for (const item of snap?.lists?.daily?.all ?? []) {
      const cur = byRepo.get(item.repo) ?? { dates: new Set<string>(), bestRank: Infinity };
      cur.dates.add(date);
      cur.bestRank = Math.min(cur.bestRank, item.rank);
      byRepo.set(item.repo, cur);
    }
  }

  const latest = dates[dates.length - 1] ?? "";
  const stats: Record<string, RepoStat> = {};

  for (const [repo, v] of byRepo) {
    let streak = 0;
    let cursor = latest;
    while (v.dates.has(cursor)) {
      streak++;
      cursor = shiftDate(cursor, -1);
    }
    stats[repo] = {
      days: v.dates.size,
      streak,
      bestRank: v.bestRank,
      lastDate: Array.from(v.dates).sort().slice(-1)[0],
    };
  }

  return stats;
}

// 扫描全部快照，统计「上榜天数 / 连续天数 / 最高排名」（以每日全语言榜为准）
function computeStats(): Record<string, RepoStat> {
  if (!existsSync(SNAPSHOT_DIR)) return {};
  const snapshots: Record<string, Snapshot> = {};
  for (const file of readdirSync(SNAPSHOT_DIR)) {
    if (!file.endsWith(".json")) continue;
    const date = file.replace(/\.json$/, "");
    const snap = readJSON<Snapshot | null>(join(SNAPSHOT_DIR, file), null);
    if (snap) snapshots[date] = snap;
  }
  return computeStatsFromSnapshots(snapshots);
}

// 收集 cutoff（含）之后所有快照中出现过的仓库名（覆盖全部周期与语言榜）
function activeReposSince(cutoff: string): Set<string> {
  const active = new Set<string>();
  if (!existsSync(SNAPSHOT_DIR)) return active;

  for (const file of readdirSync(SNAPSHOT_DIR)) {
    if (!file.endsWith(".json")) continue;
    const date = file.replace(/\.json$/, "");
    if (date < cutoff) continue;
    const snap = readJSON<Snapshot | null>(join(SNAPSHOT_DIR, file), null);
    if (!snap) continue;
    for (const period of PERIODS) {
      const byLang = snap.lists?.[period] ?? {};
      for (const lang of Object.keys(byLang)) {
        for (const item of byLang[lang] ?? []) active.add(item.repo);
      }
    }
  }

  return active;
}

async function main(): Promise<void> {
  const now = new Date();
  // 快照日期按北京时间（UTC+8）计算，避免国内用户在凌晨看到「昨天」
  const today = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const capturedAt = now.toISOString();

  const reposPath = join(DATA_DIR, "repos.json");
  const snapshotPath = join(SNAPSHOT_DIR, `${today}.json`);
  const starsPath = join(DATA_DIR, "stars.json");
  const indexPath = join(DATA_DIR, "index.json");

  const repos: Record<string, RepoMeta> = readJSON(reposPath, {});
  const stars: Record<string, StarReading[]> = readJSON(starsPath, {});
  const index = readJSON<{ dates: string[]; latest?: string }>(indexPath, { dates: [] });

  const lists: Snapshot["lists"] = { daily: {}, weekly: {}, monthly: {} };
  // 当天每个仓库的最新信息（跨多个榜单出现时，取 star 数最大的一次）
  const seen = new Map<string, ParsedRepo>();

  // 1) 采集所有榜单（单个榜单失败会重试，仍失败则记录并跳过）
  const failedLists: string[] = [];
  for (const period of PERIODS) {
    for (const language of LANGUAGES) {
      let parsed: ParsedRepo[];
      try {
        parsed = await scrapeTrending(period, language);
      } catch (e) {
        failedLists.push(`${period}/${language}`);
        console.warn(`跳过 ${period}/${language}: ${(e as Error).message}`);
        continue;
      }

      lists[period][language] = parsed.map((p, i) => ({
        rank: i + 1,
        repo: p.repo,
        starsToday: p.starsToday,
        totalStars: p.totalStars,
      }));

      for (const p of parsed) {
        const prev = seen.get(p.repo);
        if (!prev || p.totalStars > prev.totalStars) {
          seen.set(p.repo, p);
        }

        const readings = stars[p.repo] ?? [];
        const reading = readings.find((r) => r.date === today);
        if (reading) {
          reading.stars = Math.max(reading.stars, p.totalStars);
          reading.onList = true;
        } else {
          readings.push({ date: today, stars: p.totalStars, onList: true });
        }
        stars[p.repo] = readings;
      }

      await sleep(500);
    }
  }

  if (failedLists.length > 0) {
    console.warn(`本次有 ${failedLists.length} 个榜单抓取失败：${failedLists.join(", ")}`);
  }
  // 核心榜单失败时终止，避免写入不完整快照覆盖当天数据
  if ((lists.daily.all?.length ?? 0) === 0) {
    throw new Error("日榜全语言榜单抓取失败，终止本次采集（不写入不完整快照）");
  }

  // 2) 找出需要翻译的仓库（新出现或描述变化，且原文非中文、非空）
  const toTranslate = Array.from(seen.entries())
    .filter(([repo, p]) => {
      const existing = repos[repo];
      const changed = !existing || existing.description !== p.description;
      return changed && !!p.description && !containsChinese(p.description);
    })
    .map(([repo, p]) => ({ repo, description: p.description }));

  // 3) 批量翻译
  const translations = await translateBatch(toTranslate);

  // 4) 更新仓库元数据（原文已是中文则无需翻译）
  for (const [repo, p] of seen) {
    const existing = repos[repo];
    const hasChinese = containsChinese(p.description);
    const changed = !existing || existing.description !== p.description;
    // 描述变化且本次翻译失败时置空，回退显示原文，避免沿用与原文不符的旧译文
    const zh = !p.description || hasChinese
      ? null
      : translations.has(repo)
        ? translations.get(repo)!
        : changed
          ? null
          : existing?.description_zh ?? null;

    repos[repo] = {
      description: p.description,
      description_zh: zh,
      language: p.language ?? existing?.language ?? null,
      homepage: existing?.homepage ?? null,
      stars: Math.max(existing?.stars ?? 0, p.totalStars),
    };
  }

  // 5) 落盘快照与索引
  writeJSON(snapshotPath, { captured_at: capturedAt, lists } satisfies Snapshot);

  if (!index.dates.includes(today)) {
    index.dates.push(today);
    index.dates.sort();
  }
  writeJSON(indexPath, { dates: index.dates, latest: today });

  // 6) 只保留最近 30 天快照中出现过的仓库（repos / stars / stats 同步清理）
  const cutoff = shiftDate(today, -(RETENTION_DAYS - 1));
  const active = activeReposSince(cutoff);
  let pruned = 0;
  for (const repo of Object.keys(repos)) {
    if (!active.has(repo)) {
      delete repos[repo];
      pruned++;
    }
  }
  for (const repo of Object.keys(stars)) {
    if (!active.has(repo)) delete stars[repo];
  }

  writeJSON(reposPath, repos);
  writeJSON(starsPath, stars);

  // 7) 基于全部快照重算「上榜天数 / 连续天数 / 最高排名」，同样只保留活跃仓库
  const stats = computeStats();
  for (const repo of Object.keys(stats)) {
    if (!active.has(repo)) delete stats[repo];
  }
  writeJSON(join(DATA_DIR, "stats.json"), stats);

  // 8) 重新生成 RSS（日榜 Top 10 与今日新上榜）
  const { daily: feedCount, fresh: newFeedCount } = writeFeeds();

  console.log(
    `采集完成: ${today}，活跃仓库数 ${Object.keys(repos).length}（清理过期 ${pruned} 条），本次翻译 ${toTranslate.length} 条，RSS ${feedCount} 条，新上榜 RSS ${newFeedCount} 条`
  );
}

// 直接执行时运行采集（被测试 import 时不触发）
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
