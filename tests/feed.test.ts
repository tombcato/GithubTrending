import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateFeed, generateNewFeed } from "../scripts/feed";

function makeData(dates: string[], desc = "工具 & <demo>") {
  const dir = mkdtempSync(join(tmpdir(), "gt-feed-"));
  mkdirSync(join(dir, "snapshots"), { recursive: true });
  writeFileSync(join(dir, "index.json"), JSON.stringify({ dates, latest: dates[dates.length - 1] }));
  writeFileSync(
    join(dir, "repos.json"),
    JSON.stringify({
      "owner/repo": { description: "desc", description_zh: desc, language: "TypeScript" },
    })
  );
  for (const d of dates) {
    writeFileSync(
      join(dir, "snapshots", `${d}.json`),
      JSON.stringify({
        captured_at: `${d}T00:00:00Z`,
        lists: {
          daily: {
            all: [{ rank: 1, repo: "owner/repo", starsToday: 10, totalStars: 1234 }],
          },
          weekly: {},
          monthly: {},
        },
      })
    );
  }
  return dir;
}

test("生成 RSS：每天一条、倒序、时间戳按北京时间、特殊字符转义、幂等", () => {
  const dir = makeData(["2026-12-21", "2026-12-22"]);
  try {
    const xml = generateFeed(dir);
    assert.equal(xml.split("<item>").length - 1, 2);
    assert.match(xml, /<title>2026-12-22 · GitHub Trending 中文榜<\/title>/);
    assert.ok(xml.indexOf("2026-12-22") < xml.indexOf("2026-12-21"));
    // 2026-12-22 00:00 +08:00 = 2026-12-21 16:00 UTC
    assert.match(xml, /<pubDate>Mon, 21 Dec 2026 16:00:00 GMT<\/pubDate>/);
    // 摘要里的特殊字符会被 XML 转义
    assert.match(xml, /工具 &amp; &lt;demo&gt;/);
    // 同一份数据重复生成结果一致
    assert.equal(generateFeed(dir), xml);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("生成今日新上榜 RSS：只含新项目、链接指向日新榜、无新上榜不产生条目", () => {
  const dir = makeData(["2026-12-21", "2026-12-22"]);
  try {
    // 12-22 与 12-21 完全相同 -> 无新上榜，不产生条目
    assert.equal(generateNewFeed(dir).split("<item>").length - 1, 0);

    // 12-22 新增 new/repo -> 产生一条
    writeFileSync(
      join(dir, "snapshots", "2026-12-22.json"),
      JSON.stringify({
        captured_at: "2026-12-22T00:00:00Z",
        lists: {
          daily: {
            all: [
              { rank: 1, repo: "owner/repo", starsToday: 10, totalStars: 1234 },
              { rank: 2, repo: "new/repo", starsToday: 500, totalStars: 8888 },
            ],
          },
          weekly: {},
          monthly: {},
        },
      })
    );
    const xml = generateNewFeed(dir);
    assert.equal(xml.split("<item>").length - 1, 1);
    assert.match(xml, /2026-12-22 · 今日新上榜/);
    assert.match(xml, /new\/repo/);
    assert.ok(!xml.includes("owner/repo"));
    assert.match(xml, /<link>https:\/\/tombcato\.github\.io\/GithubTrending\/\?new=1<\/link>/);
    assert.match(xml, /<pubDate>Mon, 21 Dec 2026 16:00:00 GMT<\/pubDate>/);
    // 同一份数据重复生成结果一致
    assert.equal(generateNewFeed(dir), xml);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("只保留最近 30 天条目", () => {
  const end = new Date("2026-12-22T00:00:00Z");
  const dates: string[] = [];
  for (let i = 34; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  const dir = makeData(dates);
  try {
    const xml = generateFeed(dir);
    assert.equal(xml.split("<item>").length - 1, 30);
    assert.ok(!xml.includes(dates[0]));
    assert.ok(xml.includes(dates[dates.length - 1]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
