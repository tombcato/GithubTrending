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
