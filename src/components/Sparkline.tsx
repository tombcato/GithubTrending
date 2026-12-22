import { useState } from "react";
import type { MouseEvent } from "react";
import type { StarReading } from "../lib/types";

interface Props {
  readings: StarReading[];
  /** 最多展示最近多少条读数 */
  limit?: number;
  width?: number;
  height?: number;
}

interface Pt {
  x: number;
  y: number;
}

const DAY_MS = 86400000;

function dayOffset(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
}

// 用 Catmull-Rom 样条转三次贝塞尔，让折线变成圆滑曲线
function smoothPath(pts: Pt[], minY: number, maxY: number): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) {
    return `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}L${pts[1].x.toFixed(2)},${pts[1].y.toFixed(2)}`;
  }
  const clampY = (v: number) => Math.min(maxY, Math.max(minY, v));
  let d = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += `C${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
  }
  return d;
}

export default function Sparkline({ readings, limit = 30, width = 72, height = 20 }: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // 读数只在上榜当天产生，不足两条画不出趋势
  if (readings.length < 2) return null;
  const points = readings.slice(-limit);

  const values = points.map((p) => p.stars);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const valueSpan = max - min || 1;

  const spanDays = Math.max(1, dayOffset(points[0].date, points[points.length - 1].date));
  const x = (date: string) => (dayOffset(points[0].date, date) / spanDays) * (width - 2) + 1;
  const y = (stars: number) => height - 2 - ((stars - min) / valueSpan) * (height - 4);

  const first = points[0];
  const last = points[points.length - 1];

  // 按连续日期切成若干段：段内画平滑曲线，段间（缺采样日）用虚线连接
  const runs: Pt[][] = [];
  const gaps: [Pt, Pt][] = [];
  let run: Pt[] = [{ x: x(first.date), y: y(first.stars) }];
  for (let i = 1; i < points.length; i++) {
    const pt = { x: x(points[i].date), y: y(points[i].stars) };
    if (dayOffset(points[i - 1].date, points[i].date) > 1) {
      gaps.push([run[run.length - 1], pt]);
      runs.push(run);
      run = [pt];
    } else {
      run.push(pt);
    }
  }
  runs.push(run);

  // hover 时定位最近的数据点
  const handleMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    let nearest = 0;
    let best = Infinity;
    for (let i = 0; i < points.length; i++) {
      const d = Math.abs(x(points[i].date) - px);
      if (d < best) {
        best = d;
        nearest = i;
      }
    }
    setHoverIdx(nearest);
  };

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <span className="relative inline-flex" onMouseLeave={() => setHoverIdx(null)}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="shrink-0 text-emerald-500 dark:text-emerald-400"
        role="img"
        aria-label={`星标趋势，${first.date} 至 ${last.date}`}
        onMouseMove={handleMove}
      >
        <title>{`${first.date} → ${last.date}：${first.stars.toLocaleString()} → ${last.stars.toLocaleString()}`}</title>
        {gaps.map(([from, to], i) => (
          <line
            key={`gap-${i}`}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="2 2"
            opacity={0.55}
          />
        ))}
        {runs.map((pts, i) => (
          <path
            key={`run-${i}`}
            d={smoothPath(pts, 0, height)}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {hovered ? (
          <circle cx={x(hovered.date)} cy={y(hovered.stars)} r="2" fill="currentColor" />
        ) : (
          <circle cx={x(last.date)} cy={y(last.stars)} r="1.8" fill="currentColor" />
        )}
      </svg>
      {hovered && (
        <span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded bg-gray-900 px-1.5 py-0.5 text-[10px] leading-none text-white shadow dark:bg-gray-100 dark:text-gray-900">
          {hovered.date.slice(5)} · {hovered.stars.toLocaleString()}
        </span>
      )}
    </span>
  );
}
