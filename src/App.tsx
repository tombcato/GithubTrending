import { useEffect, useMemo, useState } from "react";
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

// 项目仓库地址（仓库创建后按实际地址修改）
const REPO_URL = "https://github.com/tombcato/GithubTrending";

const PERIODS: { key: Period; label: string }[] = [
  { key: "daily", label: "日榜" },
  { key: "weekly", label: "周榜" },
  { key: "monthly", label: "月榜" },
];

type SortKey = "default" | "total" | "period";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "default", label: "默认排序" },
  { key: "total", label: "总 Star" },
  { key: "period", label: "新增 Star" },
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
  const [capturedAt, setCapturedAt] = useState("");
  const [period, setPeriod] = useState<Period>("daily");
  const [language, setLanguage] = useState("all");
  const [sort, setSort] = useState<SortKey>("default");
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [error, setError] = useState("");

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
        setDate(index.latest);
        setRepos(meta);
        setStars(starData);
        setStats(statData);
      } catch (e) {
        setError("数据加载失败，请先运行 pnpm collect 采集数据：" + (e as Error).message);
      }
    })();
  }, []);

  // 切换日期时加载对应快照（历史归档）
  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    (async () => {
      try {
        const snap = await fetchJSON<Snapshot>(`./data/snapshots/${date}.json`);
        if (cancelled) return;
        setSnapshot(snap);
        setCapturedAt(snap.captured_at);
        setError("");
      } catch (e) {
        if (!cancelled) setError(`加载 ${date} 的快照失败：` + (e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [date]);

  const languages = useMemo(() => {
    if (!snapshot) return ["all"];
    const keys = Object.keys(snapshot.lists[period] ?? {});
    return keys.length ? keys : ["all"];
  }, [snapshot, period]);

  const effectiveLanguage = languages.includes(language) ? language : "all";

  const items: SnapshotItem[] = useMemo(() => {
    const base = snapshot?.lists?.[period]?.[effectiveLanguage] ?? [];
    if (sort === "default") return base;
    const arr = [...base];
    if (sort === "total") arr.sort((a, b) => b.totalStars - a.totalStars);
    else arr.sort((a, b) => b.starsToday - a.starsToday);
    // 排序后按当前顺序重新编号，排名与展示一致
    return arr.map((it, i) => ({ ...it, rank: i + 1 }));
  }, [snapshot, period, effectiveLanguage, sort]);

  const btnActive =
    "rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-gray-900";
  const btnIdle =
    "rounded-md bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700";
  const iconBtn =
    "inline-flex items-center justify-center rounded-md border border-gray-200 p-1.5 text-gray-600 hover:bg-gray-100 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-800";

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <div className="mx-auto max-w-3xl px-4 py-8">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold">GitHub Trending</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              {dates.length > 0 && (
                <select
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  aria-label="选择榜单日期"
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
                {capturedAt
                  ? `采集于 ${new Date(capturedAt).toLocaleString("zh-CN")}`
                  : "加载中…"}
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
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            <a
              href="./feed.xml"
              target="_blank"
              rel="noreferrer"
              aria-label="RSS 订阅"
              title="RSS 订阅"
              className={iconBtn}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19.199 24C19.199 13.467 10.533 4.8 0 4.8V0c13.165 0 24 10.835 24 24h-4.801zM3.291 17.415c1.814 0 3.293 1.479 3.293 3.295 0 1.813-1.485 3.29-3.301 3.29C1.47 24 0 22.526 0 20.71s1.475-3.294 3.291-3.295zM15.909 24h-4.665c0-6.169-5.075-11.245-11.244-11.245V8.09c8.727 0 15.909 7.184 15.909 15.91z" />
              </svg>
            </a>

            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="访问项目 GitHub 仓库"
              title="访问项目 GitHub 仓库"
              className={iconBtn}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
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
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className={period === p.key ? btnActive : btnIdle}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mb-2 flex flex-wrap gap-2">
          {SORTS.map((s) => (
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
          <ol className="divide-y divide-gray-200 rounded-lg border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
            {items.map((item) => (
              <RepoRow
                key={item.repo}
                item={item}
                meta={repos[item.repo]}
                stat={stats[item.repo]}
                readings={stars[item.repo]}
              />
            ))}
          </ol>
        ) : (
          !error && <p className="text-gray-500 dark:text-gray-400">暂无数据</p>
        )}
      </div>
    </div>
  );
}
