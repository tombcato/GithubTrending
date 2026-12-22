// 由已采集的数据生成 RSS：feed.xml（日榜 Top 10）与 new-feed.xml（今日新上榜），可重复执行且结果稳定
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  SITE_URL,
  readJSON,
  shiftDate,
  escapeHtml,
  buildEntries,
  newEntrants,
  renderSimpleEntriesHtml,
  type RepoMeta,
  type Snapshot,
  type SnapshotItem,
} from "./digest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "public", "data");
const OUT_PATH = join(__dirname, "..", "public", "feed.xml");
const NEW_OUT_PATH = join(__dirname, "..", "public", "new-feed.xml");

const FEED_TITLE = "GitHub Trending 中文榜";
const FEED_DESC = "每日 GitHub Trending 榜单，附机器翻译的中文简介";
const NEW_FEED_TITLE = "GitHub Trending 中文榜 · 今日新上榜";
const NEW_FEED_DESC = "每日 GitHub Trending 今日新上榜项目（昨日日榜未出现、今日新进入）";
const MAX_DAYS = 30; // 只保留最近 30 天
const TOP_N = 10; // 日榜最多列 10 个项目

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

function cdata(s: string): string {
  return `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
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
      const snap = readJSON<Snapshot | null>(join(dataDir, "snapshots", `${date}.json`), null);
      const all = snap?.lists?.daily?.all ?? [];
      if (all.length === 0) return null;
      const top = all.slice(0, TOP_N);
      return { date, top };
    })
    .filter((x): x is { date: string; top: SnapshotItem[] } => x !== null)
    .map(({ date, top }) => {
      const body = renderSimpleEntriesHtml(buildEntries(top, repos));
      const summary = renderSummary(top, repos);
      return `    <item>
      <title>${escapeXml(`${date} · ${FEED_TITLE}`)}</title>
      <link>${escapeXml(SITE_URL)}</link>
      <guid isPermaLink="false">${escapeXml(`${SITE_URL}#${date}`)}</guid>
      <pubDate>${rfc822(date)}</pubDate>
      <description>${escapeXml(summary)}</description>
      <content:encoded>${cdata(body)}</content:encoded>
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

// 今日新上榜 feed：当天没有新上榜就不产生条目
export function generateNewFeed(dataDir: string = DATA_DIR): string {
  const index = readJSON<{ dates: string[] }>(join(dataDir, "index.json"), { dates: [] });
  const repos = readJSON<Record<string, RepoMeta>>(join(dataDir, "repos.json"), {});
  const dates = index.dates.slice(-MAX_DAYS);

  const entriesByDate: { date: string; entries: ReturnType<typeof buildEntries> }[] = [];
  for (const date of [...dates].reverse()) {
    const todaySnap = readJSON<Snapshot | null>(join(dataDir, "snapshots", `${date}.json`), null);
    const todayList = todaySnap?.lists?.daily?.all ?? [];
    if (todayList.length === 0) continue;

    const prevDate = shiftDate(date, -1);
    if (!index.dates.includes(prevDate)) continue;
    const prevSnap = readJSON<Snapshot | null>(
      join(dataDir, "snapshots", `${prevDate}.json`),
      null
    );
    const prevList = prevSnap?.lists?.daily?.all ?? [];
    if (prevList.length === 0) continue;

    const fresh = newEntrants(todayList, prevList);
    if (fresh.length === 0) continue;
    entriesByDate.push({ date, entries: buildEntries(fresh, repos) });
  }

  const link = `${SITE_URL}?new=1`;
  const items = entriesByDate.map(({ date, entries }) => {
    const body = renderSimpleEntriesHtml(entries);
    const summary = entries
      .map((e, i) => {
        const short = e.desc.length > 60 ? `${e.desc.slice(0, 60)}…` : e.desc;
        return `${i + 1}. ${e.item.repo}${short ? ` — ${short}` : ""}`;
      })
      .join("\n");
    return `    <item>
      <title>${escapeXml(`${date} · 今日新上榜`)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="false">${escapeXml(`${link}#${date}`)}</guid>
      <pubDate>${rfc822(date)}</pubDate>
      <description>${escapeXml(summary)}</description>
      <content:encoded>${cdata(body)}</content:encoded>
    </item>`;
  });

  const lastBuild =
    entriesByDate.length > 0 ? rfc822(entriesByDate[0].date) : new Date(0).toUTCString();

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${escapeXml(NEW_FEED_TITLE)}</title>
    <link>${escapeXml(link)}</link>
    <description>${escapeXml(NEW_FEED_DESC)}</description>
    <language>zh-CN</language>
    <ttl>180</ttl>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <atom:link href="${escapeXml(`${SITE_URL}new-feed.xml`)}" rel="self" type="application/rss+xml"/>
${items.join("\n")}
  </channel>
</rss>
`;
}

export function writeFeeds(): { daily: number; fresh: number } {
  const dailyXml = generateFeed();
  const newXml = generateNewFeed();
  writeFileSync(OUT_PATH, dailyXml, "utf-8");
  writeFileSync(NEW_OUT_PATH, newXml, "utf-8");
  return {
    daily: dailyXml.split("<item>").length - 1,
    fresh: newXml.split("<item>").length - 1,
  };
}

// 直接执行时（pnpm feed）写入文件
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { daily, fresh } = writeFeeds();
  console.log(`已生成 feed.xml（${daily} 条）与 new-feed.xml（${fresh} 条）`);
}
