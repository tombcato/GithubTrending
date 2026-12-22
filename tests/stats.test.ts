import test from "node:test";
import assert from "node:assert/strict";
import { computeStatsFromSnapshots } from "../scripts/collect";
import type { Snapshot } from "../scripts/collect";

function snap(items: { repo: string; rank: number }[]): Snapshot {
  return {
    captured_at: "2026-12-22T00:00:00Z",
    lists: {
      daily: {
        all: items.map((it) => ({ ...it, starsToday: 1, totalStars: 100 })),
      },
      weekly: {},
      monthly: {},
    },
  };
}

test("统计上榜天数、连续天数、最高排名与最近上榜日期", () => {
  const stats = computeStatsFromSnapshots({
    "2026-12-20": snap([
      { repo: "a/a", rank: 5 },
      { repo: "c/c", rank: 9 },
    ]),
    "2026-12-21": snap([
      { repo: "a/a", rank: 3 },
      { repo: "c/c", rank: 7 },
    ]),
    "2026-12-22": snap([
      { repo: "a/a", rank: 1 },
      { repo: "b/b", rank: 4 },
    ]),
  });

  assert.deepEqual(stats["a/a"], { days: 3, streak: 3, bestRank: 1, lastDate: "2026-12-22" });
  assert.deepEqual(stats["b/b"], { days: 1, streak: 1, bestRank: 4, lastDate: "2026-12-22" });
  assert.deepEqual(stats["c/c"], { days: 2, streak: 0, bestRank: 7, lastDate: "2026-12-21" });
});

test("空快照返回空统计", () => {
  assert.deepEqual(computeStatsFromSnapshots({}), {});
});
