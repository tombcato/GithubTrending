export type Period = "daily" | "weekly" | "monthly";

export interface RepoMeta {
  description: string;
  description_zh: string | null;
  language: string | null;
  homepage: string | null;
  stars: number;
}

export interface SnapshotItem {
  rank: number;
  repo: string;
  starsToday: number;
  totalStars: number;
}

export interface Snapshot {
  captured_at: string;
  lists: Record<Period, Record<string, SnapshotItem[]>>;
}

export interface IndexFile {
  dates: string[];
  latest: string;
}

// 星标时序读数（仅在上榜当天记录）
export interface StarReading {
  date: string;
  stars: number;
  onList: boolean;
}

// 由全部快照聚合出的仓库历史统计
export interface RepoStat {
  days: number;
  streak: number;
  bestRank: number;
  lastDate: string;
}
