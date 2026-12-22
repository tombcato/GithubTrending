import { useState } from "react";
import type { RepoMeta, RepoStat, SnapshotItem, StarReading } from "../lib/types";
import { languageColor } from "../lib/langColors";
import Sparkline from "./Sparkline";

interface Props {
  item: SnapshotItem;
  meta?: RepoMeta;
  stat?: RepoStat;
  readings?: StarReading[];
}

export default function RepoRow({ item, meta, stat, readings }: Props) {
  const [showOriginal, setShowOriginal] = useState(false);

  const original = meta?.description ?? "";
  const translation = meta?.description_zh ?? null;
  const hasTranslation = !!translation;

  // 默认展示译文；点击角标后切到原文
  const showingOriginal = hasTranslation && showOriginal;
  const description = showingOriginal ? original : translation || original;

  const [owner, name] = item.repo.split("/");
  const color = languageColor(meta?.language);

  return (
    <li className="flex gap-4 px-4 py-4">
      <span className="w-8 shrink-0 pt-0.5 text-right font-mono text-sm text-gray-400 dark:text-gray-500">
        {item.rank}
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={`https://github.com/${item.repo}`}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          <span className="font-normal text-gray-400 dark:text-gray-500">{owner} /</span> {name}
        </a>

        {description && (
          <p
            className={`mt-1 text-sm leading-snug ${
              showingOriginal
                ? "text-gray-400 dark:text-gray-500"
                : "text-gray-600 dark:text-gray-300"
            }`}
          >
            {hasTranslation && (
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                title={showingOriginal ? "返回译文" : "查看原文"}
                aria-label={showingOriginal ? "返回译文" : "查看原文"}
                aria-pressed={showingOriginal}
                className="mr-1.5 inline-flex select-none items-center rounded border border-gray-300 bg-gray-50 px-1 align-middle text-[10px] font-medium leading-4 text-gray-500 hover:bg-gray-200 hover:text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              >
                {showingOriginal ? "原" : "译"}
              </button>
            )}
            {description}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
          {meta?.language && (
            <span className="inline-flex items-center gap-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/10 dark:ring-white/20"
                style={{ backgroundColor: color ?? "#9ca3af" }}
              />
              {meta.language}
            </span>
          )}
          <span>★ {item.totalStars.toLocaleString()}</span>
          <span
            className="font-medium text-green-600 dark:text-green-400"
            title="该榜单周期内新增 Star"
          >
            +{item.starsToday.toLocaleString()}
          </span>

          {stat && stat.days >= 2 && (
            <span
              className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300"
              title="累计上榜天数（以每日全语言榜计）"
            >
              上榜 {stat.days} 天
            </span>
          )}

          {stat && stat.streak >= 2 && (
            <span
              className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
              title="连续上榜天数"
            >
              连续 {stat.streak} 天
            </span>
          )}

          {stat && stat.days >= 2 && (
            <span
              className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300"
              title="历史最高排名"
            >
              最高 #{stat.bestRank}
            </span>
          )}

          {readings && readings.length >= 2 && (
            <span className="ml-auto inline-flex items-center" title="近 30 次上榜的星标趋势">
              <Sparkline readings={readings} />
            </span>
          )}
        </div>
      </div>
    </li>
  );
}
