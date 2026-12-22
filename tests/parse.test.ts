import test from "node:test";
import assert from "node:assert/strict";
import { parseTrendingHtml } from "../scripts/collect";

const article = (
  repo: string,
  desc: string,
  lang: string,
  total: string,
  delta: string
) => `
<article class="Box-row">
  <h2 class="h3 lh-condensed">
    <a href="/${repo}" class="Link"><span>${repo}</span></a>
  </h2>
  <p class="col-9 color-fg-muted my-1 pr-4">${desc}</p>
  <div class="f6 color-fg-muted mt-2">
    <span itemprop="programmingLanguage">${lang}</span>
    <a href="/${repo}/stargazers" class="Link Link--muted">${total}</a>
    <span class="d-inline-block float-sm-right">${delta}</span>
  </div>
</article>`;

test("解析日榜：仓库名、描述、语言、总星数、今日新增", () => {
  const html = article(
    "mksglu/context-mode",
    "A local plugin",
    "JavaScript",
    "38,797",
    "1,067 stars today"
  );
  const out = parseTrendingHtml(html);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], {
    repo: "mksglu/context-mode",
    description: "A local plugin",
    language: "JavaScript",
    starsToday: 1067,
    totalStars: 38797,
  });
});

test("解析周榜 / 月榜的新增星数文案", () => {
  const weekly = parseTrendingHtml(article("a/b", "desc", "Go", "1,234", "89 stars this week"));
  assert.equal(weekly[0].starsToday, 89);

  const monthly = parseTrendingHtml(
    article("a/b", "desc", "Go", "1,234", "1,024 stars this month")
  );
  assert.equal(monthly[0].starsToday, 1024);
});

test("忽略无效条目，无语言时 language 为 null", () => {
  const html =
    `<article class="Box-row"><h2><a href="/">x</a></h2></article>` +
    article("c/d", "no lang", "", "10", "2 stars today");
  const out = parseTrendingHtml(html);
  assert.equal(out.length, 1);
  assert.equal(out[0].repo, "c/d");
  assert.equal(out[0].language, null);
  assert.equal(out[0].starsToday, 2);
});
