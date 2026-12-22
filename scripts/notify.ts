// 通过 Brevo 邮件营销 API 向订阅列表发送每日邮件（今日新上榜 + 日榜 Top 10）
import { join } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  SITE_URL,
  readJSON,
  shiftDate,
  escapeHtml,
  buildEntries,
  newEntrants,
  type RepoMeta,
  type Snapshot,
  type Entry,
} from "./digest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "public", "data");
const BREVO_API = "https://api.brevo.com/v3";
const TOP_N = 10;
const MAX_DESC_LEN = 120;

export interface Digest {
  date: string;
  title: string;
  text: string;
  html: string;
}

export interface BrevoConfig {
  apiKey: string;
  listId: number;
  senderEmail: string;
  senderName?: string;
}

function renderEmailRows(entries: Entry[], badge: (item: Entry["item"]) => string): string {
  return entries
    .map(({ item, desc, language }) => {
      const repoUrl = `https://github.com/${encodeURIComponent(item.repo).replace(/%2F/g, "/")}`;
      const metaParts = [];
      if (language) metaParts.push(escapeHtml(language));
      metaParts.push(`★ ${item.totalStars.toLocaleString("en-US")}`);
      metaParts.push(`+${item.starsToday.toLocaleString("en-US")}`);
      return `<div style="padding:14px 0;border-bottom:1px solid #f3f4f6;">
  <div style="font-size:15px;font-weight:600;line-height:1.4;">
    ${badge(item)}
    <a href="${escapeHtml(repoUrl)}" style="color:#2563eb;text-decoration:none;">${escapeHtml(item.repo)}</a>
  </div>
  <div style="margin-top:4px;font-size:12px;color:#6b7280;">${metaParts.join(" · ")}</div>
  ${desc ? `<div style="margin-top:6px;font-size:13px;line-height:1.6;color:#374151;">${escapeHtml(desc)}</div>` : ""}
</div>`;
    })
    .join("\n");
}

function renderHtml(
  date: string,
  newEntries: Entry[],
  hasPrev: boolean,
  dailyEntries: Entry[],
  siteUrl: string
): string {
  const newRows =
    newEntries.length > 0
      ? renderEmailRows(
          newEntries,
          () =>
            `<span style="display:inline-block;margin-right:6px;padding:1px 6px;border-radius:4px;background:#dbeafe;color:#1d4ed8;font-size:11px;font-weight:700;vertical-align:middle;">NEW</span>`
        )
      : `<div style="padding:14px 0;font-size:13px;color:#6b7280;">${
          hasPrev ? "今日暂无新上榜项目" : "缺少昨日快照，无法判断今日新上榜项目"
        }</div>`;

  const dailyRows = renderEmailRows(
    dailyEntries,
    (item) => `<span style="color:#9ca3af;margin-right:4px;">#${item.rank}</span>`
  );

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(`GitHub Trending 日榜 + 今日新上榜 · ${date}`)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;color:#111827;">
  <div style="max-width:640px;margin:0 auto;padding:24px 16px;">
    <div style="background:#111827;border-radius:12px 12px 0 0;padding:20px 24px;color:#ffffff;">
      <div style="font-size:18px;font-weight:700;">GitHub Trending 中文榜</div>
      <div style="margin-top:4px;font-size:13px;color:#9ca3af;">${date} · 日榜 Top 10 + 今日新上榜</div>
    </div>
    <div style="background:#ffffff;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 12px 12px;padding:4px 24px 20px;">
      <div style="padding-top:16px;font-size:15px;font-weight:700;">
        今日新上榜 <span style="font-size:12px;font-weight:500;color:#6b7280;">· ${newEntries.length} 个</span>
      </div>
      ${newRows}

      <div style="margin-top:20px;padding-top:16px;border-top:2px solid #e5e7eb;font-size:15px;font-weight:700;">
        日榜 Top 10
      </div>
      ${dailyRows}

      <div style="padding-top:18px;font-size:13px;line-height:1.6;">
        <a href="${escapeHtml(siteUrl)}" style="color:#2563eb;font-weight:600;text-decoration:none;">查看主页完整榜单与历史数据 →</a>
      </div>
      <div style="margin-top:16px;padding-top:12px;border-top:1px solid #f3f4f6;font-size:12px;line-height:1.6;color:#9ca3af;">
        你收到这封邮件是因为订阅了 GitHub Trending 中文站的更新，邮件由 Brevo 发送。
        <a href="{{ unsubscribe }}" style="color:#6b7280;text-decoration:underline;">退订</a>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function renderTextLines(entries: Entry[]): string {
  return entries
    .map(({ item, desc, language }, i) => {
      const parts = [`${i + 1}. ${item.repo}`];
      if (language) parts.push(language);
      parts.push(`★ ${item.totalStars.toLocaleString("en-US")}`);
      parts.push(`+${item.starsToday.toLocaleString("en-US")}`);
      const head = parts.join(" · ");
      return desc ? `${head}\n   ${desc}` : head;
    })
    .join("\n");
}

// 生成每日摘要：今日新上榜 + 日榜 Top 10（0 新上榜也会生成，邮件仍包含日榜）
export function buildDigest(dataDir: string = DATA_DIR, siteUrl: string = SITE_URL): Digest | null {
  const index = readJSON<{ dates: string[]; latest?: string }>(join(dataDir, "index.json"), {
    dates: [],
  });
  const dates = [...index.dates].sort();
  const latest =
    index.latest && dates.includes(index.latest) ? index.latest : dates[dates.length - 1];
  if (!latest) return null;

  const todaySnap = readJSON<Snapshot | null>(join(dataDir, "snapshots", `${latest}.json`), null);
  const todayList = todaySnap?.lists?.daily?.all ?? [];
  if (todayList.length === 0) return null;

  const prevDate = shiftDate(latest, -1);
  const prevSnap = dates.includes(prevDate)
    ? readJSON<Snapshot | null>(join(dataDir, "snapshots", `${prevDate}.json`), null)
    : null;
  const prevList = prevSnap?.lists?.daily?.all ?? [];
  const hasPrev = prevList.length > 0;

  const repos = readJSON<Record<string, RepoMeta>>(join(dataDir, "repos.json"), {});
  const freshItems = hasPrev ? newEntrants(todayList, prevList) : [];
  const newEntries = buildEntries(freshItems, repos, MAX_DESC_LEN);
  const dailyEntries = buildEntries(todayList.slice(0, TOP_N), repos, MAX_DESC_LEN);

  const newText =
    newEntries.length > 0
      ? `今日新上榜（${newEntries.length} 个）\n\n${renderTextLines(newEntries)}`
      : `今日新上榜（0 个）\n\n${hasPrev ? "今日暂无新上榜项目" : "缺少昨日快照，无法判断今日新上榜项目"}`;

  const text = [
    newText,
    "",
    "日榜 Top 10",
    "",
    renderTextLines(dailyEntries),
    "",
    `查看主页完整榜单与历史数据：${siteUrl}`,
  ].join("\n");

  return {
    date: latest,
    title: `GitHub Trending 日榜 + 今日新上榜 · ${latest}`,
    text,
    html: renderHtml(latest, newEntries, hasPrev, dailyEntries, siteUrl),
  };
}

async function readBrevoError(res: Response): Promise<string> {
  const raw = await res.text().catch(() => "");
  try {
    const json = JSON.parse(raw) as { message?: string };
    if (json.message) return json.message;
  } catch {
    // 非 JSON 响应，直接返回文本片段
  }
  return raw.slice(0, 300) || `HTTP ${res.status}`;
}

// 创建 Brevo 邮件营销活动并立即发送到指定列表
export async function sendBrevoCampaign(digest: Digest, cfg: BrevoConfig): Promise<number> {
  const headers = {
    "api-key": cfg.apiKey,
    "content-type": "application/json",
    accept: "application/json",
  };

  const createRes = await fetch(`${BREVO_API}/emailCampaigns`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: `日榜 + 今日新上榜 ${digest.date}`,
      subject: digest.title,
      sender: {
        name: cfg.senderName?.trim() || "GitHub Trending 中文榜",
        email: cfg.senderEmail,
      },
      type: "classic",
      htmlContent: digest.html,
      recipients: { listIds: [cfg.listId] },
      replyTo: cfg.senderEmail,
      tag: "trending-daily",
    }),
  });

  if (!createRes.ok) {
    throw new Error(`Brevo 创建活动失败：${await readBrevoError(createRes)}`);
  }

  const created = (await createRes.json().catch(() => null)) as { id?: number } | null;
  const campaignId = created?.id;
  if (typeof campaignId !== "number") {
    throw new Error("Brevo 创建活动失败：响应中缺少活动 ID");
  }

  const sendRes = await fetch(`${BREVO_API}/emailCampaigns/${campaignId}/sendNow`, {
    method: "POST",
    headers,
  });
  if (!sendRes.ok) {
    throw new Error(`Brevo 发送活动失败：${await readBrevoError(sendRes)}`);
  }

  return campaignId;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run") || process.env.DRY_RUN === "1";
  const force = process.argv.includes("--force") || process.env.FORCE_NOTIFY === "true";

  const digest = buildDigest();
  if (!digest) {
    console.log("缺少当日日榜快照，跳过推送");
    return;
  }

  if (dryRun) {
    console.log(`[dry-run] ${digest.title}\n\n${digest.text}`);
    if (process.argv.includes("--html")) {
      console.log(`\n--- HTML ---\n\n${digest.html}`);
    }
    return;
  }

  // 定时推送时校验最新快照是否为北京时间今天，避免当天采集失败时重复推送旧榜单
  if (!force) {
    const today = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (digest.date !== today) {
      console.warn(`最新快照 ${digest.date} 不是北京时间今天（${today}），跳过推送`);
      return;
    }
  }

  const apiKey = process.env.BREVO_API_KEY?.trim();
  const listIdRaw = process.env.BREVO_LIST_ID?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  if (!apiKey || !listIdRaw || !senderEmail) {
    console.warn("未配置 BREVO_API_KEY / BREVO_LIST_ID / BREVO_SENDER_EMAIL，跳过推送");
    return;
  }

  const listId = Number(listIdRaw);
  if (!Number.isInteger(listId) || listId <= 0) {
    console.warn(`BREVO_LIST_ID 无效：${listIdRaw}，跳过推送`);
    return;
  }

  const campaignId = await sendBrevoCampaign(digest, {
    apiKey,
    listId,
    senderEmail,
    senderName: process.env.BREVO_SENDER_NAME,
  });
  console.log(`已通过 Brevo 发送：${digest.title}（活动 #${campaignId}）`);
}

// 直接执行时（pnpm notify）运行
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
