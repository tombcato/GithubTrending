import type { StarReading } from "../lib/types";

interface Props {
  readings: StarReading[];
  /** 最多展示最近多少条读数 */
  limit?: number;
  width?: number;
  height?: number;
}

const DAY_MS = 86400000;

function dayOffset(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
}

export default function Sparkline({ readings, limit = 30, width = 72, height = 20 }: Props) {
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

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 text-emerald-500 dark:text-emerald-400"
      role="img"
      aria-label={`星标趋势，${first.date} 至 ${last.date}`}
    >
      <title>{`${first.date} → ${last.date}：${first.stars.toLocaleString()} → ${last.stars.toLocaleString()}`}</title>
      {points.slice(1).map((p, i) => {
        const prev = points[i];
        // 中间缺采样的日子用虚线连接
        const dashed = dayOffset(prev.date, p.date) > 1;
        return (
          <line
            key={p.date}
            x1={x(prev.date)}
            y1={y(prev.stars)}
            x2={x(p.date)}
            y2={y(p.stars)}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray={dashed ? "2 2" : undefined}
            opacity={dashed ? 0.55 : 1}
          />
        );
      })}
      <circle cx={x(last.date)} cy={y(last.stars)} r="1.8" fill="currentColor" />
    </svg>
  );
}
