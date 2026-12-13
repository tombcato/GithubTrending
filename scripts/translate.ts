import OpenAI from "openai";

function env(name: string, fallback: string): string {
  return process.env[name]?.trim() || fallback;
}

const client = new OpenAI({
  baseURL: env("TRANSLATE_BASE_URL", "https://index-translate.bilibili.com/v1"),
  apiKey: env("TRANSLATE_API_KEY", "index"),
});

const MODEL = env("TRANSLATE_MODEL", "Index-Translate-35B-A3B");
// 单次请求最多翻译多少条描述
const BATCH_SIZE = 20;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface TranslateItem {
  repo: string;
  description: string;
}

async function translateOne(text: string): Promise<string | null> {
  try {
    const res = await client.chat.completions.create({
      model: MODEL,
      temperature: 0,
      messages: [
        {
          role: "user",
          content:
            "将以下开源项目简介翻译为简洁中文，保留技术术语、专有名词与英文标识符，直接输出译文，不要任何解释。\n\n" +
            text,
        },
      ],
    });
    return res.choices[0]?.message?.content?.trim() || null;
  } catch (e) {
    console.warn(`翻译失败: ${(e as Error).message}`);
    return null;
  }
}

function parseJSONArray(text: string): unknown[] | null {
  const cleaned = text.replace(/```(?:json)?/g, "").trim();
  try {
    const v = JSON.parse(cleaned);
    return Array.isArray(v) ? v : null;
  } catch {
    /* 非纯 JSON，尝试提取其中的数组块 */
  }
  const m = cleaned.match(/\[[\s\S]*\]/);
  if (m) {
    try {
      const v = JSON.parse(m[0]);
      return Array.isArray(v) ? v : null;
    } catch {
      /* 解析失败 */
    }
  }
  return null;
}

async function translateOneBatch(descriptions: string[]): Promise<(string | null)[]> {
  if (descriptions.length === 0) return [];
  try {
    const res = await client.chat.completions.create({
      model: MODEL,
      temperature: 0,
      messages: [
        {
          role: "user",
          content:
            "将下面的开源项目简介逐条翻译为简洁中文，保留技术术语、专有名词与英文标识符。输出一个 JSON 数组，数组长度与输入条数完全一致，元素顺序与输入一致，每个元素是对应条目的中文译文。不要输出任何解释或额外文字。\n\n" +
            JSON.stringify(descriptions),
        },
      ],
    });
    const text = res.choices[0]?.message?.content?.trim() ?? "";
    const arr = parseJSONArray(text);
    if (arr && arr.length === descriptions.length) {
      return arr.map((s) => (typeof s === "string" && s.trim() ? s.trim() : null));
    }
    console.warn("批量翻译结果解析失败，回退为逐条翻译");
  } catch (e) {
    console.warn(`批量翻译请求失败，回退为逐条翻译: ${(e as Error).message}`);
  }

  const out: (string | null)[] = [];
  for (const d of descriptions) {
    out.push(await translateOne(d));
    await sleep(200);
  }
  return out;
}

export async function translateBatch(items: TranslateItem[]): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const chunk = items.slice(i, i + BATCH_SIZE);
    const arr = await translateOneBatch(chunk.map((c) => c.description));
    chunk.forEach((c, j) => result.set(c.repo, arr[j] ?? null));
  }
  return result;
}
