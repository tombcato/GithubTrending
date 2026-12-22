import { useEffect, useRef, useState } from "react";
import type { RepoMeta, RepoStat, SnapshotItem, StarReading } from "../lib/types";
import { languageColor } from "../lib/langColors";
import Sparkline from "./Sparkline";

interface Props {
  item: SnapshotItem;
  meta?: RepoMeta;
  stat?: RepoStat;
  readings?: StarReading[];
  /** 相对昨日排名变动：正数=上升，负数=下降，null=今日新上榜，undefined=不展示 */
  rankDelta?: number | null;
  /** 当前是否为日榜（上榜天数统计基于全语言日榜，仅日榜展示） */
  isDaily: boolean;
}

export default function RepoRow({ item, meta, stat, readings, rankDelta, isDaily }: Props) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const descRef = useRef<HTMLParagraphElement>(null);

  const original = meta?.description ?? "";
  const translation = meta?.description_zh ?? null;
  const hasTranslation = !!translation;

  // 默认展示译文；点击角标后切到原文
  const showingOriginal = hasTranslation && showOriginal;
  const description = showingOriginal ? original : translation || original;

  // 描述内容变化（切换原文/译文）时先收起
  useEffect(() => {
    setExpanded(false);
  }, [description]);

  // 折叠状态下测量是否超过三行，决定是否显示「展开」
  useEffect(() => {
    if (expanded) return;
    const el = descRef.current;
    if (!el) return;
    setTruncated(el.scrollHeight > el.clientHeight + 1);
  }, [description, expanded, showingOriginal]);

  const [owner, name] = item.repo.split("/");
  const color = languageColor(meta?.language);

  return (
    <li className="flex min-h-[6.5rem] gap-4 py-4 pl-4 pr-8">
      <div className="flex w-10 shrink-0 flex-col items-end gap-1 pt-0.5">
        <span className="font-mono text-sm leading-none text-gray-400 dark:text-gray-500">
          {item.rank}
        </span>
        {rankDelta !== undefined && (
          <span
            className={`font-mono text-[10px] leading-none ${
              rankDelta === null
                ? "font-semibold text-blue-600 dark:text-blue-400"
                : rankDelta > 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : rankDelta < 0
                    ? "text-red-500 dark:text-red-400"
                    : "text-gray-400 dark:text-gray-500"
            }`}
            title={
              rankDelta === null
                ? "昨日未上榜，今日新上榜"
                : rankDelta > 0
                  ? `较昨日上升 ${rankDelta} 位`
                  : rankDelta < 0
                    ? `较昨日下降 ${-rankDelta} 位`
                    : "较昨日排名持平"
            }
          >
            {rankDelta === null
              ? "NEW"
              : rankDelta > 0
                ? `▲${rankDelta}`
                : rankDelta < 0
                  ? `▼${-rankDelta}`
                  : "—"}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 pr-10">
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
            ref={descRef}
            className={`mt-1 text-sm font-semibold leading-snug ${
              expanded ? "" : "line-clamp-3"
            } ${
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
        {truncated && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-0.5 text-xs text-blue-600 hover:underline dark:text-blue-400"
          >
            {expanded ? "收起" : "展开"}
          </button>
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

          {isDaily && stat && stat.days >= 2 && (
            <span
              className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
              title="累计上榜天数（以每日全语言榜计）"
            >
              上榜 {stat.days} 天
            </span>
          )}
        </div>
      </div>

      <div className="relative flex shrink-0 items-center">
        <span
          className="font-semibold text-green-600 dark:text-green-400"
          title="该榜单周期内新增 Star"
        >
          +{item.starsToday.toLocaleString()}
        </span>
        {readings && readings.length >= 2 && (
          <span className="absolute bottom-0 right-0 inline-flex items-center">
            <Sparkline readings={readings} />
          </span>
        )}
      </div>
    </li>
  );
}
