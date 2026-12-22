import { load } from "cheerio";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { translateBatch } from "./translate";
import { writeFeed } from "./feed";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "public", "data");
const SNAPSHOT_DIR = join(DATA_DIR, "snapshots");

type Period = "daily" | "weekly" | "monthly";

const PERIODS: Period[] = ["daily", "weekly", "monthly"];
// GitHub trending 支持的常用语言；"all" 表示全语言榜
const LANGUAGES = ["all", "python", "typescript", "javascript", "rust", "go", "java", "cpp"];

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

interface Snapshot {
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

async function scrapeTrending(period: Period, language: string): Promise<ParsedRepo[]> {
  const langPath = language === "all" ? "" : `/${language}`;
  const qs = period === "daily" ? "" : `?since=${period}`;
  const url = `https://github.com/trending${langPath}${qs}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "github-trending-zh/0.1",
      Accept: "text/html",
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }

  const html = await res.text();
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

interface RepoStat {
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

// 扫描全部快照，统计「上榜天数 / 连续天数 / 最高排名」（以每日全语言榜为准）
function computeStats(): Record<string, RepoStat> {
  if (!existsSync(SNAPSHOT_DIR)) return {};

  const dates = readdirSync(SNAPSHOT_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""))
    .sort();

  const byRepo = new Map<string, { dates: Set<string>; bestRank: number }>();
  for (const date of dates) {
    const snap = readJSON<Snapshot | null>(join(SNAPSHOT_DIR, `${date}.json`), null);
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

  // 1) 采集所有榜单
  for (const period of PERIODS) {
    for (const language of LANGUAGES) {
      let parsed: ParsedRepo[];
      try {
        parsed = await scrapeTrending(period, language);
      } catch (e) {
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
    const zh = !p.description || hasChinese
      ? null
      : translations.has(repo)
        ? translations.get(repo)!
        : existing?.description_zh ?? null;

    repos[repo] = {
      description: p.description,
      description_zh: zh,
      language: p.language ?? existing?.language ?? null,
      homepage: existing?.homepage ?? null,
      stars: Math.max(existing?.stars ?? 0, p.totalStars),
    };
  }

  // 5) 落盘
  writeJSON(snapshotPath, { captured_at: capturedAt, lists } satisfies Snapshot);

  if (!index.dates.includes(today)) {
    index.dates.push(today);
    index.dates.sort();
  }
  writeJSON(indexPath, { dates: index.dates, latest: today });

  writeJSON(reposPath, repos);
  writeJSON(starsPath, stars);

  // 6) 基于全部快照重算「上榜天数 / 连续天数 / 最高排名」
  writeJSON(join(DATA_DIR, "stats.json"), computeStats());

  // 7) 重新生成 RSS（日榜一条）
  const feedCount = writeFeed();

  console.log(
    `采集完成: ${today}，累计仓库数 ${Object.keys(repos).length}，本次翻译 ${toTranslate.length} 条，RSS ${feedCount} 条`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
