"use client";

import { useMemo, useState } from "react";
import { BarChart, Delta, PeriodTabs } from "@/components/charts";
import {
  PERIOD_LABEL,
  bucketize,
  change,
  fmtHours,
  fmtKwh,
  type UsagePeriod,
  type UsagePoint,
} from "@/lib/analytics";

/**
 * A person's own charging, by day, week or month.
 *
 * `now` comes from the server so the page renders the same buckets on both
 * sides; letting the browser pick its own "now" would disagree with the server
 * render for a moment around midnight and flash.
 */
export function UsagePanel({ points, now }: { points: UsagePoint[]; now: string }) {
  const [period, setPeriod] = useState<UsagePeriod>("week");
  const buckets = useMemo(() => bucketize(points, period, now), [points, period, now]);

  const cur = buckets[buckets.length - 1];
  const prev = buckets[buckets.length - 2];
  const words = PERIOD_LABEL[period];

  const tiles = [
    { label: "Sessions", value: String(cur.sessions) },
    { label: "Time", value: fmtHours(cur.minutes) },
  ];

  return (
    <section
      className="surface rise mt-4 rounded-[20px] border border-white/70 bg-white/[0.93] px-4 pb-4 pt-4 shadow-[0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-md"
      style={{ "--index": 2 } as React.CSSProperties}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[0.9375rem] font-bold text-[var(--color-ink)]">My usage</h2>
        <PeriodTabs value={period} onChange={setPeriod} />
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <div className="text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
            {words.current}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="tnum text-[1.875rem] font-bold leading-none text-[var(--color-ink)]">
              {fmtKwh(cur.kwh)}
            </span>
            <span className="text-[0.8125rem] font-medium text-[var(--color-ink-muted)]">kWh</span>
          </div>
          <div className="mt-1.5">
            <Delta pct={change(cur.kwh, prev.kwh)} against={words.previous} />
          </div>
        </div>
        <div className="flex gap-4 text-right">
          {tiles.map((t) => (
            <div key={t.label}>
              <div className="text-[0.5625rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
                {t.label}
              </div>
              <div className="tnum mt-1 text-[1rem] font-bold leading-none text-[var(--color-ink)]">{t.value}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 border-t border-[var(--color-line)] pt-3">
        <BarChart
          key={period}
          bars={buckets.map((b) => ({
            key: b.key,
            label: b.label,
            title: b.title,
            value: b.kwh,
            detail: `${b.sessions} session${b.sessions === 1 ? "" : "s"} · ${fmtHours(b.minutes)}`,
          }))}
          unit="kWh"
          format={fmtKwh}
          highlightKey={cur.key}
          height={112}
          labelEvery={period === "day" ? 2 : period === "week" ? 3 : 2}
        />
      </div>
    </section>
  );
}
