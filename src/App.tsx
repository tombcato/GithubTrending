import { Fragment, useEffect, useMemo, useState } from "react";
import type {
  IndexFile,
  Period,
  RepoMeta,
  RepoStat,
  Snapshot,
  SnapshotItem,
  StarReading,
} from "./lib/types";
import { fetchJSON } from "./lib/fetchData";
import RepoRow from "./components/RepoRow";
import LanguageFilter from "./components/LanguageFilter";
import SubscribeModal from "./components/SubscribeModal";

// 项目仓库地址（仓库创建后按实际地址修改）
const REPO_URL = "https://github.com/tombcato/GithubTrending";

const PERIODS: { key: Period; label: string }[] = [
  { key: "daily", label: "日榜" },
  { key: "weekly", label: "周榜" },
  { key: "monthly", label: "月榜" },
];

type SortKey = "default" | "total" | "period" | "rankChange";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "default", label: "默认排序" },
  { key: "total", label: "总 Star" },
  { key: "period", label: "新增 Star" },
  { key: "rankChange", label: "排名变动" },
];

type Theme = "light" | "dark";

const THEME_KEY = "gt-theme";

function getInitialTheme(): Theme {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const [repos, setRepos] = useState<Record<string, RepoMeta>>({});
  const [stars, setStars] = useState<Record<string, StarReading[]>>({});
  const [stats, setStats] = useState<Record<string, RepoStat>>({});
  const [dates, setDates] = useState<string[]>([]);
  const [latest, setLatest] = useState("");
  const [date, setDate] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [prevSnapshot, setPrevSnapshot] = useState<Snapshot | null>(null);
  const [capturedAt, setCapturedAt] = useState("");
  const [period, setPeriod] = useState<Period>("daily");
  const [language, setLanguage] = useState("all");
  const [sort, setSort] = useState<SortKey>("default");
  const [onlyNew, setOnlyNew] = useState(false);
  const [subscribeOpen, setSubscribeOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  // 首屏：日期索引 + 仓库元数据 + 星标时序 + 历史统计
  useEffect(() => {
    (async () => {
      try {
        const [index, meta, starData, statData] = await Promise.all([
          fetchJSON<IndexFile>("./data/index.json"),
          fetchJSON<Record<string, RepoMeta>>("./data/repos.json"),
          // 以下两个文件允许缺失（早期数据尚未生成）
          fetchJSON<Record<string, StarReading[]>>("./data/stars.json").catch(() => ({})),
          fetchJSON<Record<string, RepoStat>>("./data/stats.json").catch(() => ({})),
        ]);
        setDates(index.dates);
        setLatest(index.latest);

        // 从 URL 恢复筛选状态，支持分享链接与刷新保留
        const q = new URLSearchParams(window.location.search);
        const qDate = q.get("date");
        setDate(qDate && index.dates.includes(qDate) ? qDate : index.latest);
        const qPeriod = q.get("period");
        const nextPeriod: Period =
          qPeriod === "weekly" || qPeriod === "monthly" || qPeriod === "daily" ? qPeriod : "daily";
        setPeriod(nextPeriod);
        const qLanguage = q.get("language");
        if (qLanguage) setLanguage(qLanguage);
        const qSort = q.get("sort");
        if (qSort === "default" || qSort === "total" || qSort === "period" || qSort === "rankChange") {
          // 排名变动排序只在日榜可用
          setSort(qSort === "rankChange" && nextPeriod !== "daily" ? "default" : qSort);
        }
        // 「仅看今日新上榜」只在日榜可用
        if (q.get("new") === "1" && nextPeriod === "daily") setOnlyNew(true);

        setRepos(meta);
        setStars(starData);
        setStats(statData);
      } catch (e) {
        setLoading(false);
        setError("数据加载失败，请先运行 pnpm collect 采集数据：" + (e as Error).message);
      }
    })();
  }, []);

  // 切换日期时加载对应快照（历史归档），并顺带加载前一日快照用于计算排名变动
  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    setLoading(true);
    // 只认严格的「前一天」：若该日快照缺失，则视为无昨日数据
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    const prevDay = d.toISOString().slice(0, 10);
    const prevDate = dates.includes(prevDay) ? prevDay : "";
    (async () => {
      try {
        const [snap, prev] = await Promise.all([
          fetchJSON<Snapshot>(`./data/snapshots/${date}.json`),
          prevDate
            ? fetchJSON<Snapshot>(`./data/snapshots/${prevDate}.json`).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setSnapshot(snap);
        setPrevSnapshot(prev);
        setCapturedAt(snap.captured_at);
        setError("");
      } catch (e) {
        if (!cancelled) setError(`加载 ${date} 的快照失败：` + (e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [date, dates]);

  const languages = useMemo(() => {
    if (!snapshot) return ["all"];
    const keys = Object.keys(snapshot.lists[period] ?? {});
    return keys.length ? keys : ["all"];
  }, [snapshot, period]);

  const effectiveLanguage = languages.includes(language) ? language : "all";

  // 昨日日榜同语言榜单是否存在（用于「日新榜」判断今日新上榜）
  const dailyPrevList = prevSnapshot?.lists?.daily?.[effectiveLanguage] ?? [];
  const canFilterNew = dailyPrevList.length > 0;
  const onlyNewActive = period === "daily" && onlyNew && canFilterNew;

  // 切到周/月榜或所选日期缺少昨日快照时，自动关闭日新榜
  useEffect(() => {
    if (!snapshot) return;
    if (period !== "daily" || !canFilterNew) setOnlyNew(false);
  }, [snapshot, period, canFilterNew]);

  // 把筛选状态同步到 URL，便于分享与刷新保留（默认值不写入，保持地址简洁）
  useEffect(() => {
    if (!date || !latest || !snapshot) return;
    const q = new URLSearchParams();
    if (date !== latest) q.set("date", date);
    if (period !== "daily") q.set("period", period);
    if (effectiveLanguage !== "all") q.set("language", effectiveLanguage);
    if (sort !== "default") q.set("sort", sort);
    if (onlyNewActive) q.set("new", "1");
    const qs = q.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`
    );
  }, [date, latest, snapshot, period, effectiveLanguage, sort, onlyNewActive]);

  // 排名变动只对日榜有意义，且仅在默认排序 / 排名变动排序 / 仅看今日新上榜下展示
  const showRankDelta =
    period === "daily" && (sort === "default" || sort === "rankChange" || onlyNewActive);

  // 各仓库相对昨日的排名变动（正数=上升，负数=下降，null=昨日未上榜的新项目）
  const rankDeltaByRepo = useMemo(() => {
    const base = snapshot?.lists?.[period]?.[effectiveLanguage] ?? [];
    const prev = prevSnapshot?.lists?.[period]?.[effectiveLanguage] ?? [];
    const map = new Map<string, number | null>();
    // 缺少昨日榜单时不产生变动数据，避免全部被误判为新上榜
    if (prev.length === 0) return map;
    const prevRank = new Map(prev.map((it) => [it.repo, it.rank]));
    for (const it of base) {
      const p = prevRank.get(it.repo);
      map.set(it.repo, p === undefined ? null : p - it.rank);
    }
    return map;
  }, [snapshot, prevSnapshot, period, effectiveLanguage]);

  const items: SnapshotItem[] = useMemo(() => {
    let base = snapshot?.lists?.[period]?.[effectiveLanguage] ?? [];
    // 仅看今日新上榜：昨日同周期同语言榜未出现的项目
    if (onlyNewActive) {
      base = base.filter((it) => rankDeltaByRepo.get(it.repo) === null);
    }
    if (sort === "default") {
      // 筛选后按当前顺序重新编号，排名与展示一致
      return onlyNewActive ? base.map((it, i) => ({ ...it, rank: i + 1 })) : base;
    }
    const arr = [...base];
    if (sort === "total") arr.sort((a, b) => b.totalStars - a.totalStars);
    else if (sort === "period") arr.sort((a, b) => b.starsToday - a.starsToday);
    else {
      // 按排名变动排序：升幅最大的在前，新项目排在最后
      const delta = (it: SnapshotItem) => rankDeltaByRepo.get(it.repo) ?? null;
      arr.sort((a, b) => {
        const da = delta(a);
        const db = delta(b);
        if (da === null && db === null) return 0;
        if (da === null) return 1;
        if (db === null) return -1;
        return db - da;
      });
    }
    // 排序后按当前顺序重新编号，排名与展示一致
    return arr.map((it, i) => ({ ...it, rank: i + 1 }));
  }, [snapshot, period, effectiveLanguage, sort, rankDeltaByRepo, onlyNewActive]);

  const btnActive =
    "rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-gray-900";
  const btnIdle =
    "rounded-md bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700";
  const iconBtn =
    "inline-flex items-center justify-center rounded-md border border-gray-200 p-1.5 text-gray-600 hover:bg-gray-100 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-800";
  // 右上角三个图标统一为 18px 线性图标，保证线条粗细与圆角一致
  const iconSvg = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold">GitHub Trending</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              {dates.length > 0 && (
                <select
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  aria-label="选择榜单日期"
                  title="榜单日期按北京时间（UTC+8）归档"
                  className="rounded border border-gray-300 bg-white px-1.5 py-0.5 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                >
                  {[...dates].reverse().map((d) => (
                    <option key={d} value={d}>
                      {d === latest ? `${d}（最新）` : d}
                    </option>
                  ))}
                </select>
              )}
              <span>
                {loading
                  ? "加载中…"
                  : capturedAt
                    ? `采集于 ${new Date(capturedAt).toLocaleString("zh-CN")}`
                    : ""}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
              title={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
              className={iconBtn}
            >
              {theme === "dark" ? (
                <svg {...iconSvg}>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : (
                <svg {...iconSvg}>
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSubscribeOpen(true)}
              aria-label="订阅"
              title="订阅"
              className={iconBtn}
            >
              <svg {...iconSvg}>
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
            </button>

            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="访问项目 GitHub 仓库"
              title="访问项目 GitHub 仓库"
              className={iconBtn}
            >
              <svg {...iconSvg}>
                <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
                <path d="M9 18c-4.51 2-5-2-7-2" />
              </svg>
            </a>
          </div>
        </header>

        {error && <div className="mb-4 text-red-500 dark:text-red-400">{error}</div>}

        {latest && date && date !== latest && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <span>正在查看 {date} 的历史快照</span>
            <button
              type="button"
              onClick={() => {
                setDate(latest);
                setLanguage("all");
              }}
              className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-transparent dark:text-amber-200 dark:hover:bg-amber-500/20"
            >
              回到最新
            </button>
          </div>
        )}

        <div className="mb-2 flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <Fragment key={p.key}>
              <button
                onClick={() => {
                  setPeriod(p.key);
                  // 日榜：关闭日新榜
                  if (p.key === "daily") setOnlyNew(false);
                  // 排名变动排序只在日榜可用，切到周/月榜时回到默认排序
                  if (p.key !== "daily") {
                    if (sort === "rankChange") setSort("default");
                    setOnlyNew(false);
                  }
                }}
                className={period === p.key && !onlyNewActive ? btnActive : btnIdle}
              >
                {p.label}
              </button>
              {p.key === "daily" && (
                <button
                  type="button"
                  onClick={() => {
                    setPeriod("daily");
                    setOnlyNew(true);
                  }}
                  disabled={!canFilterNew}
                  title={
                    canFilterNew
                      ? "只显示昨日未上榜、今日新进入的项目"
                      : "缺少昨日快照，无法判断新上榜"
                  }
                  className={`${onlyNewActive ? btnActive : btnIdle} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  日新榜
                </button>
              )}
            </Fragment>
          ))}
        </div>

        <div className="mb-2 flex flex-wrap gap-2">
          {SORTS.filter((s) => s.key !== "rankChange" || period === "daily").map((s) => (
            <button
              key={s.key}
              onClick={() => setSort(s.key)}
              className={sort === s.key ? btnActive : btnIdle}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="mb-4">
          <LanguageFilter
            languages={languages}
            value={effectiveLanguage}
            onChange={setLanguage}
          />
        </div>

        {items.length > 0 ? (
          <ol
            className={`divide-y divide-gray-200 rounded-lg border border-gray-200 transition-opacity dark:divide-gray-800 dark:border-gray-800 ${
              loading ? "pointer-events-none opacity-50" : ""
            }`}
          >
            {items.map((item) => (
              <RepoRow
                key={item.repo}
                item={item}
                meta={repos[item.repo]}
                stat={stats[item.repo]}
                readings={stars[item.repo]}
                rankDelta={showRankDelta ? rankDeltaByRepo.get(item.repo) : undefined}
                isDaily={period === "daily"}
              />
            ))}
          </ol>
        ) : (
          !error && (
            <p className="text-gray-500 dark:text-gray-400">
              {loading ? "加载中…" : onlyNewActive ? "今日暂无新上榜项目" : "暂无数据"}
            </p>
          )
        )}

        <footer className="mt-10 border-t border-gray-200 pt-4 text-xs leading-relaxed text-gray-500 dark:border-gray-800 dark:text-gray-400">
          <p>
            数据抓取自 GitHub Trending 公开页面，每 3 小时自动更新；中文简介由机器翻译生成，仅供参考。本项目与
            GitHub 官方无隶属关系。
          </p>
          <p className="mt-1">
            日期按北京时间（UTC+8）归档；GitHub Trending 的「今日」按 UTC 日界统计，北京时间凌晨时段的日榜为
            UTC 前一天的榜单。
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <a
              href="./feed.xml"
              target="_blank"
              rel="noreferrer"
              className="hover:text-gray-700 hover:underline dark:hover:text-gray-200"
            >
              RSS 订阅
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-gray-700 hover:underline dark:hover:text-gray-200"
            >
              GitHub 仓库
            </a>
            <span>历史数据以 JSON 形式永久保存在 git 仓库中</span>
          </p>
        </footer>
      </div>
      <SubscribeModal open={subscribeOpen} onClose={() => setSubscribeOpen(false)} />
    </div>
  );
}
