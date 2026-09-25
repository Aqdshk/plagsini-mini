"use client";

import { useState } from "react";
import type { UsagePeriod } from "@/lib/analytics";
import { PERIOD_LABEL } from "@/lib/analytics";

/**
 * Charts for the usage and report screens.
 *
 * Drawn with plain elements rather than a chart library. The app has no other
 * use for one, and a few coloured bars do not justify a hundred kilobytes on a
 * phone in a car park. Plain elements also keep the text crisp at any width,
 * which an SVG stretched to fit does not.
 *
 * Both sit inside a white `.surface` card, so the ink tokens here read dark.
 */

export type Bar = {
  key: string;
  label: string;
  title: string;
  value: number;
  /** A second line in the readout, such as "3 sessions · 2h 10m". */
  detail?: string;
};

export function PeriodTabs({
  value,
  onChange,
  className = "",
}: {
  value: UsagePeriod;
  onChange: (p: UsagePeriod) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex rounded-[12px] bg-[var(--color-surface-sunken)] p-1 ${className}`}
    >
      {(Object.keys(PERIOD_LABEL) as UsagePeriod[]).map((p) => (
        <button
          key={p}
          role="tab"
          aria-selected={value === p}
          onClick={() => onChange(p)}
          className={`rounded-[9px] px-3.5 py-1.5 text-[0.75rem] font-semibold transition ${
            value === p
              ? "bg-[#0f2b3c] text-white shadow-[0_2px_8px_rgba(15,43,60,0.25)]"
              : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          }`}
        >
          {PERIOD_LABEL[p].tab}
        </button>
      ))}
    </div>
  );
}

/**
 * Vertical bars with a readout above them.
 *
 * The readout shows the bar you last tapped, or the highlighted one (the
 * current day, week or month) until you do. Hover is not enough on its own:
 * this is used on phones, where there is no hover.
 */
export function BarChart({
  bars,
  unit,
  format,
  highlightKey,
  height = 132,
  labelEvery = 1,
}: {
  bars: Bar[];
  unit: string;
  format: (n: number) => string;
  highlightKey?: string;
  height?: number;
  /** Print every Nth axis label, so 24 hours do not collide on a phone. */
  labelEvery?: number;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const max = Math.max(...bars.map((b) => b.value), 0);
  const active = bars.find((b) => b.key === (picked ?? highlightKey)) ?? bars[bars.length - 1];

  return (
    <div>
      <div className="flex min-h-[2.75rem] items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">
            {active?.title}
          </div>
          {active?.detail ? (
            <div className="truncate text-[0.6875rem] text-[var(--color-ink-muted)]">{active.detail}</div>
          ) : null}
        </div>
        <div className="shrink-0 text-right">
          <span className="tnum text-[1.25rem] font-bold leading-none text-[var(--color-ink)]">
            {active ? format(active.value) : "0"}
          </span>
          <span className="ml-1 text-[0.6875rem] font-medium text-[var(--color-ink-muted)]">{unit}</span>
        </div>
      </div>

      <div className="relative mt-3" style={{ height }}>
        {/* Gridlines at the top, middle and floor, with the top one labelled so
            the bar heights mean something without an axis. */}
        {[1, 0.5, 0].map((f) => (
          <div
            key={f}
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#0f2b3c]/10"
            style={{ bottom: `${f * 100}%` }}
          />
        ))}
        {max > 0 ? (
          <span className="tnum pointer-events-none absolute right-0 top-0 -translate-y-full pb-0.5 text-[0.5625rem] text-[var(--color-ink-muted)]">
            {format(max)}
          </span>
        ) : null}

        <div className="absolute inset-0 flex items-end gap-[3px] sm:gap-1.5">
          {bars.map((b) => {
            const on = b.key === active?.key;
            const pct = max > 0 ? (b.value / max) * 100 : 0;
            return (
              <button
                key={b.key}
                type="button"
                onClick={() => setPicked(b.key)}
                onMouseEnter={() => setPicked(b.key)}
                aria-label={`${b.title}: ${format(b.value)} ${unit}`}
                className="group flex h-full min-w-0 flex-1 items-end"
              >
                <span
                  className={`block w-full rounded-t-[5px] transition-[height,background-color] duration-300 ${
                    on
                      ? "bg-[linear-gradient(180deg,#18cfa0,#08a978)] shadow-[0_4px_14px_rgba(8,169,120,0.35)]"
                      : "bg-[#0f2b3c]/[0.13] group-hover:bg-[#0f2b3c]/25"
                  }`}
                  // A sliver even at zero, so an empty day still reads as a day.
                  style={{ height: `max(${pct}%, 3px)` }}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-1.5 flex gap-[3px] sm:gap-1.5">
        {bars.map((b, i) => (
          <span
            key={b.key}
            className={`min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[0.5625rem] ${
              b.key === active?.key ? "font-bold text-[var(--color-ink)]" : "text-[var(--color-ink-muted)]"
            }`}
          >
            {i % labelEvery === 0 || b.key === active?.key ? b.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars for rankings: energy by bay, by person. */
export function RankBars({
  rows,
  unit,
  format,
  empty,
}: {
  rows: { key: string; label: string; sub?: string; value: number }[];
  unit: string;
  format: (n: number) => string;
  empty: string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  if (rows.length === 0) {
    return <p className="py-6 text-center text-[0.8125rem] text-[var(--color-ink-muted)]">{empty}</p>;
  }
  return (
    <div className="space-y-3.5">
      {rows.map((r, i) => (
        <div key={r.key}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-[0.8125rem] font-medium text-[var(--color-ink)]">
              {r.label}
              {r.sub ? (
                <span className="ml-2 font-[family-name:var(--font-geist-mono)] text-[0.6875rem] font-normal text-[var(--color-ink-muted)]">
                  {r.sub}
                </span>
              ) : null}
            </span>
            <span className="tnum shrink-0 text-[0.8125rem] font-semibold text-[var(--color-ink)]">
              {format(r.value)}
              <span className="ml-1 text-[0.6875rem] font-normal text-[var(--color-ink-muted)]">{unit}</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#0f2b3c]/[0.08]">
            <div
              className={`h-full rounded-full ${
                i === 0 ? "bg-[linear-gradient(90deg,#08a978,#18cfa0)]" : "bg-[#08a978]/55"
              }`}
              style={{ width: `${max > 0 ? Math.max((r.value / max) * 100, 2) : 0}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** "+12% vs last week", coloured by direction. Neutral when there is no baseline. */
export function Delta({ pct, against }: { pct: number | null; against: string }) {
  if (pct === null) {
    return <span className="text-[0.6875rem] text-[var(--color-ink-muted)]">No data {against}</span>;
  }
  const up = pct >= 0;
  return (
    <span className="text-[0.6875rem] text-[var(--color-ink-muted)]">
      <span className={`font-semibold ${up ? "text-[#0e8a5f]" : "text-[#b4541a]"}`}>
        {up ? "▲" : "▼"} {Math.abs(pct).toFixed(0)}%
      </span>{" "}
      vs {against}
    </span>
  );
}
