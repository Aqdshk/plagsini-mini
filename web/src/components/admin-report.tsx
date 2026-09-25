"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { AdminSession } from "@/lib/data";
import { BarChart, Delta, PeriodTabs, RankBars } from "@/components/charts";
import {
  BUCKET_COUNT,
  PERIOD_LABEL,
  bucketize,
  byHour,
  change,
  fmtHours,
  fmtKwh,
  type UsagePeriod,
} from "@/lib/analytics";

/** How the whole chart range is described under each tab. */
const RANGE: Record<UsagePeriod, string> = {
  day: `Last ${BUCKET_COUNT.day} days`,
  week: `Last ${BUCKET_COUNT.week} weeks`,
  month: `Last ${BUCKET_COUNT.month} months`,
};

/** The session table is for spot checks, not export; past this it is noise. */
const TABLE_ROWS = 100;

function Panel({
  title,
  aside,
  index,
  className = "",
  children,
}: {
  title: string;
  aside?: ReactNode;
  index: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`surface rise rounded-[20px] border border-white/70 bg-white/[0.93] p-4 shadow-[0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-md sm:p-5 ${className}`}
      style={{ "--index": index } as React.CSSProperties}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[0.875rem] font-bold text-[var(--color-ink)]">{title}</h2>
        {aside ? (
          <span className="shrink-0 text-[0.6875rem] text-[var(--color-ink-muted)]">{aside}</span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function pct(n: number): string {
  return n < 10 ? n.toFixed(1) : n.toFixed(0);
}

export function AdminReport({
  sessions,
  bayCount,
  now,
}: {
  sessions: AdminSession[];
  bayCount: number;
  now: string;
}) {
  const [period, setPeriod] = useState<UsagePeriod>("week");
  const words = PERIOD_LABEL[period];

  const buckets = useMemo(() => bucketize(sessions, period, now), [sessions, period, now]);
  const cur = buckets[buckets.length - 1];
  const prev = buckets[buckets.length - 2];
  const from = buckets[0].start;
  const to = cur.end;

  // Everything below the headline covers the whole chart range, so the
  // rankings and the table agree with the bars above them.
  const inRange = useMemo(
    () =>
      sessions.filter((s) => {
        const t = new Date(s.startedAt).getTime();
        return t >= from && t < to;
      }),
    [sessions, from, to],
  );

  // Drivers per bucket, for the readout under each bar.
  const driversPer = useMemo(() => {
    const sets = new Map<string, Set<number>>();
    for (const s of inRange) {
      const t = new Date(s.startedAt).getTime();
      const b = buckets.find((x) => t >= x.start && t < x.end);
      if (!b) continue;
      const set = sets.get(b.key) ?? new Set<number>();
      set.add(s.staffId);
      sets.set(b.key, set);
    }
    return sets;
  }, [inRange, buckets]);

  /**
   * Share of available bay time spent charging. The current bucket is measured
   * only up to now: judged against the whole week on a Tuesday, every week
   * would look quiet until Sunday.
   */
  const nowMs = new Date(now).getTime();
  function utilisation(b: { start: number; end: number; minutes: number }): number | null {
    if (bayCount === 0) return null;
    const span = (Math.min(b.end, nowMs) - b.start) / 60_000;
    if (span <= 0) return null;
    return Math.min((b.minutes / (bayCount * span)) * 100, 100);
  }
  const utilCur = utilisation(cur);
  const utilPrev = utilisation(prev);

  const hours = useMemo(() => byHour(inRange, from, to), [inRange, from, to]);
  const busiest = hours.indexOf(Math.max(...hours));

  const byBay = useMemo(() => {
    const map = new Map<string, { key: string; label: string; value: number; count: number }>();
    for (const s of inRange) {
      const row = map.get(s.chargerId) ?? { key: s.chargerId, label: s.chargerName, value: 0, count: 0 };
      row.value += s.energyKwh;
      row.count += 1;
      map.set(s.chargerId, row);
    }
    return [...map.values()]
      .sort((a, b) => b.value - a.value)
      .map((r) => ({ ...r, sub: `${r.count}x` }));
  }, [inRange]);

  const byStaff = useMemo(() => {
    const map = new Map<number, { key: string; label: string; plate: string; value: number; count: number }>();
    for (const s of inRange) {
      const row =
        map.get(s.staffId) ??
        { key: String(s.staffId), label: s.staffName, plate: s.plate, value: 0, count: 0 };
      row.value += s.energyKwh;
      row.count += 1;
      map.set(s.staffId, row);
    }
    return [...map.values()]
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
      .map((r) => ({ ...r, sub: `${r.plate} · ${r.count}x` }));
  }, [inRange]);

  const tiles = [
    {
      label: `Energy · ${words.current}`,
      value: fmtKwh(cur.kwh),
      unit: "kWh",
      delta: change(cur.kwh, prev.kwh),
    },
    {
      label: "Sessions",
      value: String(cur.sessions),
      unit: "",
      delta: change(cur.sessions, prev.sessions),
    },
    {
      label: "Charging time",
      value: fmtHours(cur.minutes),
      unit: "",
      delta: change(cur.minutes, prev.minutes),
    },
    {
      label: "Utilisation",
      value: utilCur === null ? "–" : pct(utilCur),
      unit: utilCur === null ? "" : "%",
      delta: utilCur === null || utilPrev === null ? null : change(utilCur, utilPrev),
    },
  ];

  return (
    <>
      <div
        className="rise mt-6 flex flex-wrap items-center justify-between gap-3"
        style={{ "--index": 1 } as React.CSSProperties}
      >
        <div className="surface rounded-[14px] border border-white/70 bg-white/[0.93] p-1 shadow-[0_10px_28px_rgba(0,0,0,0.2)]">
          <PeriodTabs value={period} onChange={setPeriod} className="bg-transparent" />
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-[0.75rem] text-[var(--color-ink-muted)] sm:inline">
            {RANGE[period]} · {bayCount} bay{bayCount === 1 ? "" : "s"}
          </span>
          {/* A plain link, not fetch: the browser's own download handling is
              what makes this work on a phone as well as a desktop. */}
          <a
            href={`/api/admin/export?period=${period}`}
            download
            className="inline-flex items-center gap-2 rounded-[12px] bg-[linear-gradient(135deg,#08b981,#18cfa0)] px-4 py-2.5 text-[0.8125rem] font-bold text-white shadow-[0_8px_20px_rgba(8,185,129,0.3)] transition hover:-translate-y-0.5 active:scale-[0.98]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
            Export Excel
          </a>
        </div>
      </div>

      <div
        className="rise mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"
        style={{ "--index": 2 } as React.CSSProperties}
      >
        {tiles.map((t) => (
          <div
            key={t.label}
            className="surface rounded-[18px] border border-white/70 bg-white/[0.93] px-4 py-4 shadow-[0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-md"
          >
            <div className="truncate text-[0.5625rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
              {t.label}
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="tnum text-[1.5rem] font-bold leading-none text-[var(--color-ink)]">
                {t.value}
              </span>
              {t.unit ? (
                <span className="text-[0.6875rem] font-medium text-[var(--color-ink-muted)]">{t.unit}</span>
              ) : null}
            </div>
            <div className="mt-2">
              <Delta pct={t.delta} against={words.previous} />
            </div>
          </div>
        ))}
      </div>

      <Panel title="Energy delivered" aside={RANGE[period]} index={3} className="mt-4">
        <BarChart
          key={period}
          bars={buckets.map((b) => {
            const drivers = driversPer.get(b.key)?.size ?? 0;
            const u = utilisation(b);
            return {
              key: b.key,
              label: b.label,
              title: b.title,
              value: b.kwh,
              detail: [
                `${b.sessions} session${b.sessions === 1 ? "" : "s"}`,
                `${drivers} driver${drivers === 1 ? "" : "s"}`,
                fmtHours(b.minutes),
                u === null ? null : `${pct(u)}% used`,
              ]
                .filter(Boolean)
                .join(" · "),
            };
          })}
          unit="kWh"
          format={fmtKwh}
          highlightKey={cur.key}
          height={170}
          labelEvery={period === "week" ? 2 : 1}
        />
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel
          title="Busy hours"
          aside={inRange.length ? `Peak ${String(busiest).padStart(2, "0")}:00` : undefined}
          index={4}
        >
          <BarChart
            key={`h-${period}`}
            bars={hours.map((n, h) => {
              const hh = String(h).padStart(2, "0");
              return {
                key: String(h),
                label: hh,
                title: `${hh}:00 to ${String((h + 1) % 24).padStart(2, "0")}:00`,
                value: n,
                detail: `Sessions started, ${RANGE[period].toLowerCase()}`,
              };
            })}
            unit={hours[busiest] === 1 ? "session" : "sessions"}
            format={(n) => String(n)}
            highlightKey={inRange.length ? String(busiest) : undefined}
            height={130}
            labelEvery={3}
          />
        </Panel>

        <Panel title="Energy by bay" aside={RANGE[period]} index={5}>
          <RankBars rows={byBay} unit="kWh" format={fmtKwh} empty="No charging in this range." />
        </Panel>
      </div>

      <Panel title="Top drivers" aside={RANGE[period]} index={6} className="mt-4">
        <RankBars rows={byStaff} unit="kWh" format={fmtKwh} empty="No charging in this range." />
      </Panel>

      <Panel
        title="Sessions"
        aside={
          inRange.length > TABLE_ROWS ? `Latest ${TABLE_ROWS} of ${inRange.length}` : `${inRange.length} in range`
        }
        index={7}
        className="mt-4"
      >
        {inRange.length === 0 ? (
          <p className="py-6 text-center text-[0.8125rem] text-[var(--color-ink-muted)]">
            No completed sessions in this range.
          </p>
        ) : (
          <div className="-mx-4 overflow-x-auto sm:-mx-5">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-line)]">
                  {["Staff", "Bay", "Started", "Duration", "Energy", "Peak"].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-2.5 text-[0.5625rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-ink-muted)] first:pl-4 sm:first:pl-5"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inRange.slice(0, TABLE_ROWS).map((s) => (
                  <tr key={s.transactionRef} className="border-b border-[var(--color-line)] last:border-0">
                    <td className="px-4 py-3 sm:pl-5">
                      <div className="text-[0.8125rem] font-medium text-[var(--color-ink)]">{s.staffName}</div>
                      <div className="font-[family-name:var(--font-geist-mono)] text-[0.6875rem] text-[var(--color-ink-muted)]">
                        {s.plate}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[0.8125rem] text-[var(--color-ink-soft)]">{s.chargerName}</td>
                    <td className="tnum px-4 py-3 font-[family-name:var(--font-geist-mono)] text-[0.75rem] text-[var(--color-ink-muted)]">
                      {mytStamp(s.startedAt)}
                    </td>
                    <td className="tnum px-4 py-3 font-[family-name:var(--font-geist-mono)] text-[0.8125rem] text-[var(--color-ink-soft)]">
                      {fmtHours(s.durationMin)}
                    </td>
                    <td className="tnum px-4 py-3 font-[family-name:var(--font-geist-mono)] text-[0.8125rem] font-semibold text-[var(--color-ink)]">
                      {fmtKwh(s.energyKwh)}
                    </td>
                    <td className="tnum px-4 py-3 font-[family-name:var(--font-geist-mono)] text-[0.8125rem] text-[var(--color-ink-muted)]">
                      {s.peakKw.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

/** "2026-09-18 07:30" in Malaysian time, the same on server and browser. */
function mytStamp(iso: string): string {
  return new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().replace("T", " ").slice(0, 16);
}
