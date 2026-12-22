// 由已采集的数据生成 RSS（日榜一条），可重复执行且结果稳定
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "public", "data");
const OUT_PATH = join(__dirname, "..", "public", "feed.xml");

// 站点地址（若换了部署地址，只改这里）
const SITE_URL = "https://tombcato.github.io/GithubTrending/";
const FEED_TITLE = "GitHub Trending 中文榜";
const FEED_DESC = "每日 GitHub Trending 榜单，附机器翻译的中文简介";
const MAX_DAYS = 30; // 只保留最近 30 天
const TOP_N = 10; // 每条最多列 10 个项目

interface SnapshotItem {
  rank: number;
  repo: string;
  starsToday: number;
  totalStars: number;
}

interface RepoMeta {
  description: string;
  description_zh: string | null;
  language: string | null;
}

function readJSON<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// 固定用北京时间当天 00:00，保证同一天重复生成的时间戳一致（幂等）
function rfc822(date: string): string {
  return new Date(`${date}T00:00:00+08:00`).toUTCString();
}

function renderItemBody(date: string, items: SnapshotItem[], repos: Record<string, RepoMeta>): string {
  return items
    .map((it) => {
      const meta = repos[it.repo];
      const desc = meta?.description_zh || meta?.description || "";
      const parts = [
        `<strong>#${it.rank}</strong>`,
        `<a href="https://github.com/${escapeXml(it.repo)}">${escapeXml(it.repo)}</a>`,
      ];
      if (meta?.language) parts.push(escapeXml(meta.language));
      parts.push(`★ ${it.totalStars.toLocaleString("en-US")}`);
      parts.push(`+${it.starsToday.toLocaleString("en-US")} 今日`);

      const head = parts.join(" · ");
      return desc
        ? `<p>${head}<br/>${escapeXml(desc)}</p>`
        : `<p>${head}</p>`;
    })
    .join("\n");
}

function renderSummary(items: SnapshotItem[], repos: Record<string, RepoMeta>): string {
  return items
    .map((it, i) => {
      const meta = repos[it.repo];
      const desc = meta?.description_zh || meta?.description || "";
      const short = desc.length > 60 ? `${desc.slice(0, 60)}…` : desc;
      return `${i + 1}. ${it.repo}${short ? ` — ${short}` : ""}`;
    })
    .join("\n");
}

export function generateFeed(dataDir: string = DATA_DIR): string {
  const index = readJSON<{ dates: string[] }>(join(dataDir, "index.json"), { dates: [] });
  const repos = readJSON<Record<string, RepoMeta>>(join(dataDir, "repos.json"), {});

  const dates = index.dates.slice(-MAX_DAYS);

  const items = [...dates]
    .reverse()
    .map((date) => {
      const snap = readJSON<{ lists: { daily: { all?: SnapshotItem[] } } } | null>(
        join(dataDir, "snapshots", `${date}.json`),
        null
      );
      const all = snap?.lists?.daily?.all ?? [];
      if (all.length === 0) return null;
      const top = all.slice(0, TOP_N);
      return { date, top };
    })
    .filter((x): x is { date: string; top: SnapshotItem[] } => x !== null)
    .map(({ date, top }) => {
      const body = renderItemBody(date, top, repos);
      const summary = renderSummary(top, repos);
      return `    <item>
      <title>${escapeXml(`${date} · ${FEED_TITLE}`)}</title>
      <link>${escapeXml(SITE_URL)}</link>
      <guid isPermaLink="false">${escapeXml(`${SITE_URL}#${date}`)}</guid>
      <pubDate>${rfc822(date)}</pubDate>
      <description>${escapeXml(summary)}</description>
      <content:encoded><![CDATA[${body}]]></content:encoded>
    </item>`;
    });

  const lastBuild = dates.length > 0 ? rfc822(dates[dates.length - 1]) : new Date(0).toUTCString();

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${escapeXml(FEED_TITLE)}</title>
    <link>${escapeXml(SITE_URL)}</link>
    <description>${escapeXml(FEED_DESC)}</description>
    <language>zh-CN</language>
    <ttl>180</ttl>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <atom:link href="${escapeXml(`${SITE_URL}feed.xml`)}" rel="self" type="application/rss+xml"/>
${items.join("\n")}
  </channel>
</rss>
`;
}

export function writeFeed(): number {
  const xml = generateFeed();
  writeFileSync(OUT_PATH, xml, "utf-8");
  return xml.split("<item>").length - 1;
}

// 直接执行时（pnpm feed）写入文件
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = writeFeed();
  console.log(`已生成 feed.xml（${count} 条）`);
}
