import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildDigest, sendBrevoCampaign } from "../scripts/notify";

function item(repo: string, rank: number, starsToday = 100, totalStars = 1000) {
  return { rank, repo, starsToday, totalStars };
}

function writeSnapshot(dir: string, date: string, repos: ReturnType<typeof item>[]) {
  writeFileSync(
    join(dir, "snapshots", `${date}.json`),
    JSON.stringify({
      captured_at: `${date}T00:00:00Z`,
      lists: { daily: { all: repos }, weekly: {}, monthly: {} },
    })
  );
}

function makeData() {
  const dir = mkdtempSync(join(tmpdir(), "gt-notify-"));
  mkdirSync(join(dir, "snapshots"), { recursive: true });
  writeFileSync(
    join(dir, "index.json"),
    JSON.stringify({ dates: ["2026-12-21", "2026-12-22"], latest: "2026-12-22" })
  );
  writeSnapshot(dir, "2026-12-21", [item("old/repo", 1)]);
  writeSnapshot(dir, "2026-12-22", [
    item("old/repo", 1),
    item("new/one", 2, 500, 12345),
    item("new/two", 3, 200, 2345),
  ]);
  writeFileSync(
    join(dir, "repos.json"),
    JSON.stringify({
      "old/repo": {
        description: "old repo desc",
        description_zh: "老项目",
        language: "Go",
      },
      "new/one": {
        description: "new one desc",
        description_zh: "新项目 <一号> & 工具",
        language: "Rust",
      },
      "new/two": {
        description: "new two desc",
        description_zh: null,
        language: null,
      },
    })
  );
  return dir;
}

test("生成每日摘要：今日新上榜 + 日榜 Top 10、译文回退、HTML 转义与站点/退订链接", () => {
  const dir = makeData();
  try {
    const digest = buildDigest(dir, "https://example.com/");
    assert.ok(digest);
    assert.equal(digest.date, "2026-12-22");
    assert.match(digest.title, /日榜 \+ 今日新上榜/);
    assert.match(digest.title, /2026-12-22/);

    // 文本版：两个区块都有
    assert.match(digest.text, /今日新上榜（2 个）/);
    assert.match(digest.text, /日榜 Top 10/);
    assert.match(digest.text, /new\/one/);
    assert.match(digest.text, /new\/two/);
    assert.match(digest.text, /old\/repo/);
    assert.match(digest.text, /新项目 <一号> & 工具/);
    assert.match(digest.text, /new two desc/);
    assert.match(digest.text, /https:\/\/example\.com\//);

    // HTML 版：转义、NEW 标识、日榜、站点链接、Brevo 退订占位
    assert.match(digest.html, /今日新上榜/);
    assert.match(digest.html, /日榜 Top 10/);
    assert.match(digest.html, /new\/one/);
    assert.match(digest.html, /new\/two/);
    assert.match(digest.html, /old\/repo/);
    assert.match(digest.html, /新项目 &lt;一号&gt; &amp; 工具/);
    assert.match(digest.html, /new two desc/);
    assert.match(digest.html, /NEW/);
    assert.match(digest.html, /href="https:\/\/example\.com\/"/);
    assert.match(digest.html, /href="\{\{ unsubscribe \}\}"/);
    assert.match(digest.html, /Brevo/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("今日 0 新上榜仍生成邮件（含日榜 Top 10）；缺少昨日快照时提示无法判断", () => {
  const dir = makeData();
  try {
    // 今日与昨日完全一致 -> 新上榜 0，但仍发送日榜
    writeSnapshot(dir, "2026-12-22", [item("old/repo", 1)]);
    const digest = buildDigest(dir, "https://example.com/");
    assert.ok(digest);
    assert.match(digest.text, /今日新上榜（0 个）/);
    assert.match(digest.text, /今日暂无新上榜项目/);
    assert.match(digest.text, /日榜 Top 10/);
    assert.match(digest.text, /old\/repo/);
    assert.match(digest.html, /今日暂无新上榜项目/);
    assert.match(digest.html, /old\/repo/);

    // 缺少昨日快照 -> 仍发送日榜，新上榜区提示缺少快照
    writeFileSync(
      join(dir, "index.json"),
      JSON.stringify({ dates: ["2026-12-22"], latest: "2026-12-22" })
    );
    const noPrev = buildDigest(dir, "https://example.com/");
    assert.ok(noPrev);
    assert.match(noPrev.html, /缺少昨日快照/);
    assert.match(noPrev.html, /old\/repo/);

    // 缺少当日日榜快照 -> 不生成
    writeSnapshot(dir, "2026-12-22", []);
    assert.equal(buildDigest(dir, "https://example.com/"), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Brevo 发送：创建活动并立即发送、请求头与列表 ID 正确、失败抛错", async () => {
  const originalFetch = globalThis.fetch;
  const calls: { url: string; method: string; apiKey: string | null; body: string }[] = [];

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const headers = new Headers(init?.headers);
    calls.push({
      url,
      method: init?.method ?? "GET",
      apiKey: headers.get("api-key"),
      body: String(init?.body ?? ""),
    });
    if (url.endsWith("/emailCampaigns")) {
      return new Response(JSON.stringify({ id: 42 }), { status: 201 });
    }
    return new Response(null, { status: 204 });
  }) as typeof fetch;

  try {
    const digest = { date: "2026-12-22", title: "标题", text: "正文", html: "<p>正文</p>" };
    const id = await sendBrevoCampaign(digest, {
      apiKey: "xkeysib-test",
      listId: 7,
      senderEmail: "sender@example.com",
      senderName: "测试发件人",
    });
    assert.equal(id, 42);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, "https://api.brevo.com/v3/emailCampaigns");
    assert.equal(calls[0].apiKey, "xkeysib-test");
    const body = JSON.parse(calls[0].body);
    assert.equal(body.subject, "标题");
    assert.equal(body.htmlContent, "<p>正文</p>");
    assert.deepEqual(body.recipients, { listIds: [7] });
    assert.equal(body.sender.email, "sender@example.com");
    assert.equal(body.sender.name, "测试发件人");
    assert.equal(calls[1].url, "https://api.brevo.com/v3/emailCampaigns/42/sendNow");
    assert.equal(calls[1].method, "POST");

    // 创建活动失败
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: "invalid api key" }), {
        status: 401,
      })) as typeof fetch;
    await assert.rejects(
      () =>
        sendBrevoCampaign(digest, {
          apiKey: "bad",
          listId: 7,
          senderEmail: "sender@example.com",
        }),
      /invalid api key/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
