// RSS / 邮件共用的数据读取与摘要渲染工具
import { existsSync, readFileSync } from "node:fs";

// 站点地址（若换了部署地址，只改这里）
export const SITE_URL = "https://tombcato.github.io/GithubTrending/";

export interface SnapshotItem {
  rank: number;
  repo: string;
  starsToday: number;
  totalStars: number;
}

export interface RepoMeta {
  description: string;
  description_zh: string | null;
  language: string | null;
}

export interface Snapshot {
  captured_at: string;
  lists: {
    daily?: Record<string, SnapshotItem[]>;
    weekly?: Record<string, SnapshotItem[]>;
    monthly?: Record<string, SnapshotItem[]>;
  };
}

export interface Entry {
  item: SnapshotItem;
  desc: string;
  language: string | null;
}

export function readJSON<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

export function shiftDate(date: string, delta: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 组装条目：中文译文优先，回退原文；maxDescLen 为 0 表示不截断
export function buildEntries(
  items: SnapshotItem[],
  repos: Record<string, RepoMeta>,
  maxDescLen = 0
): Entry[] {
  return items.map((item) => {
    const meta = repos[item.repo];
    const rawDesc = meta?.description_zh || meta?.description || "";
    const desc =
      maxDescLen > 0 && rawDesc.length > maxDescLen
        ? `${rawDesc.slice(0, maxDescLen)}…`
        : rawDesc;
    return { item, desc, language: meta?.language ?? null };
  });
}

// 计算某天的「今日新上榜」：当日日榜全语言中，前一日未出现的仓库
export function newEntrants(
  todayList: SnapshotItem[],
  prevList: SnapshotItem[]
): SnapshotItem[] {
  const prevRepos = new Set(prevList.map((it) => it.repo));
  return todayList.filter((it) => !prevRepos.has(it.repo));
}

// RSS content:encoded 用的简洁 HTML 列表
export function renderSimpleEntriesHtml(entries: Entry[]): string {
  return entries
    .map(({ item, desc, language }) => {
      const parts = [
        `<strong>#${item.rank}</strong>`,
        `<a href="https://github.com/${escapeHtml(item.repo)}">${escapeHtml(item.repo)}</a>`,
      ];
      if (language) parts.push(escapeHtml(language));
      parts.push(`★ ${item.totalStars.toLocaleString("en-US")}`);
      parts.push(`+${item.starsToday.toLocaleString("en-US")} 今日`);
      const head = parts.join(" · ");
      return desc ? `<p>${head}<br/>${escapeHtml(desc)}</p>` : `<p>${head}</p>`;
    })
    .join("\n");
}
