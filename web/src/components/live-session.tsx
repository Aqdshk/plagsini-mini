"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SocRing } from "@/components/soc-ring";
import { StopChargeButton } from "@/components/charge-buttons";
import { CircuitBackdrop } from "@/components/circuit-backdrop";
import type { LiveSession } from "@/lib/data";
import { priceFor, rm } from "@/lib/money";

function elapsed(startedAt: string) {
  const ms = Date.now() - new Date(startedAt).getTime();
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h > 0 ? `${h}:` : ""}${h > 0 ? String(m).padStart(2, "0") : m}:${String(s).padStart(2, "0")}`;
}

/**
 * How long ago the charger last reported, in words.
 *
 * A charger decides for itself how often it sends MeterValues, and this
 * fleet's DC unit sends one a minute. The app polls far more often than that,
 * so for most of every minute the same numbers come back, and a screen of
 * unchanging figures reads as a broken app. Saying when the reading is from
 * turns a mystery into a fact.
 */
function readingAge(readingAt: string | null): string | null {
  if (!readingAt) return null;
  const at = Date.parse(readingAt);
  if (!Number.isFinite(at)) return null;
  const secs = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (secs < 10) return "just now";
  if (secs < 90) return `${secs}s ago`;
  return `${Math.round(secs / 60)} min ago`;
}

/** One reading. Mono and tabular so digits hold their column as values tick. */
function Reading({
  label,
  value,
  unit,
  ticking = false,
}: {
  label: string;
  value: string;
  unit?: string;
  /** A value that moves on its own, so server and client text differ by design. */
  ticking?: boolean;
}) {
  return (
    <div className="px-4 py-3.5 text-center">
      <div className="text-[0.5625rem] font-medium uppercase tracking-[0.12em] text-white/35">
        {label}
      </div>
      <div className="mt-1.5 flex items-baseline justify-center gap-0.5">
        <span
          suppressHydrationWarning={ticking}
          className="tnum font-[family-name:var(--font-geist-mono)] text-[1.125rem] leading-none text-white"
        >
          {value}
        </span>
        {unit ? <span className="text-[0.625rem] text-white/35">{unit}</span> : null}
      </div>
    </div>
  );
}

export function LiveSessionView({
  initial,
  demo,
  ratePerKwh,
}: {
  initial: LiveSession;
  demo: boolean;
  /** RM per kWh agreed at start, for the running cost. */
  ratePerKwh: number;
}) {
  const router = useRouter();
  const [session, setSession] = useState(initial);
  const [clock, setClock] = useState(() => elapsed(initial.startedAt));
  const [stale, setStale] = useState(false);
  const [age, setAge] = useState<string | null>(null);

  // The duration ticks locally every second so it never looks frozen, while the
  // telemetry refreshes on the slower poll below. Polling every second would
  // multiply load on PlagSini for nothing: OCPP MeterValues arrive every few
  // seconds at best.
  useEffect(() => {
    const t = setInterval(() => {
      setClock(elapsed(session.startedAt));
      // Ages the last reading without asking the platform again.
      setAge(readingAge(session.readingAt));
    }, 1000);
    return () => clearInterval(t);
  }, [session.startedAt, session.readingAt]);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const res = await fetch(`/api/session/${session.transactionRef}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { status: string; live: LiveSession | null };
        if (cancelled) return;

        if (data.status !== "active") {
          // Stopped at the charger, or the car is full. Straight to the bill.
          // Replace rather than push: a finished session is not a page to go
          // back to.
          router.replace(`/receipt/${encodeURIComponent(session.transactionRef)}`);
          return;
        }
        if (data.live) {
          setSession(data.live);
          setStale(false);
        } else {
          // Reachable but unreadable: keep the last known figures on screen and
          // mark them, rather than blanking to zero and alarming the reader.
          setStale(true);
        }
      } catch {
        if (!cancelled) setStale(true);
      }
    }

    const t = setInterval(poll, 5000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [session.transactionRef, router]);

  const dash = (n: number | null) => (n === null ? "—" : n.toFixed(1));
  /**
   * Power, in whichever unit does not round the reading away.
   *
   * A car on this AC charger draws single-digit kilowatts, so kW is right for
   * the normal case. But a small genuine load reads as 0.009 kW, and printing
   * "0.0 kW" beside a ring that is visibly animating says the app is confused.
   * Below a kilowatt the honest figure is watts.
   */
  const power = (kw: number | null): { value: string; unit: string } => {
    if (kw === null) return { value: dash(null), unit: "kW" };
    if (kw < 1) return { value: Math.round(kw * 1000).toString(), unit: "W" };
    return { value: kw.toFixed(1), unit: "kW" };
  };
  const pw = power(session.powerKw);

  /** Same reasoning for energy: 2 Wh delivered is not "0.0 kWh". */
  const energy = (kwh: number | null): { value: string; unit: string } => {
    if (kwh === null) return { value: dash(null), unit: "kWh" };
    if (kwh > 0 && kwh < 1) return { value: Math.round(kwh * 1000).toString(), unit: "Wh" };
    return { value: kwh.toFixed(2), unit: "kWh" };
  };
  const en = energy(session.energyKwh);

  // 1 W rather than 100 W. This charger reports an exact 0 W when idle and a
  // steady 9 W with a phone on the test rig, so anything above a watt is a real
  // load. The old 100 W floor was picked for cars and hid every small one,
  // leaving the dial dead while energy was genuinely accumulating.
  const flowing = !stale && session.powerKw > 0.001;

  return (
    <div className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-10 pt-10 sm:px-6">
      <header className="rise flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
            {session.chargerName}
          </p>
          <h1 className="mt-1 text-[1.875rem] font-bold leading-[1.1] tracking-[-0.035em] text-[var(--color-ink)]">
            Charging
          </h1>
        </div>
        <span className="shrink-0 pb-1 font-[family-name:var(--font-geist-mono)] text-[0.6875rem] text-[var(--color-ink-muted)]">
          {session.transactionRef}
        </span>
      </header>

      {/* The dark panel is the one place the app goes heavy: it is read at a
          glance, outdoors, often against sunlight bouncing off a windscreen. */}
      <section
        className="rise relative mt-6 overflow-hidden rounded-[1.25rem] bg-[var(--color-night)]"
        style={{ "--index": 1 } as React.CSSProperties}
      >
        <CircuitBackdrop />

        {/* Status strip. Without this the screen looks identical whether the
            car is drawing 50 kW or the connection died ten minutes ago. */}
        <div className="relative flex items-center justify-between border-b border-white/8 px-5 py-3">
          <span className="inline-flex items-center gap-2 text-[0.625rem] font-medium uppercase tracking-[0.14em]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                stale
                  ? "bg-[var(--color-pending-ink)]"
                  : flowing
                    ? "live-dot bg-[var(--color-volt)]"
                    : "bg-white/40"
              }`}
            />
            <span className={stale ? "text-[var(--color-pending)]" : flowing ? "text-[var(--color-volt)]" : "text-white/50"}>
              {stale ? "Reconnecting" : flowing ? "Charging" : "Connected, idle"}
            </span>
          </span>

          <span className="flex items-center gap-2">
            {age ? (
              <span className="text-[0.5625rem] uppercase tracking-[0.1em] text-white/35">
                Reading {age}
              </span>
            ) : null}
            {demo ? (
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-[0.5625rem] font-medium uppercase tracking-[0.1em] text-white/55">
                Simulated
              </span>
            ) : null}
          </span>
        </div>

        <div className="relative px-5 pb-6 pt-7">
          {/* Solid ground directly behind the ring. The backdrop is scaled to
              cover the panel, so where its traces land depends on the phone's
              shape, and on some they ran behind the ring and showed through
              the glow, half hidden. Sizing this to the ring's own box keeps
              every trace clear of it on any screen. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_closest-side,#14161a_78%,rgba(20,22,26,0.85)_90%,rgba(20,22,26,0)_100%)]"
          />
          <SocRing
            soc={session.soc}
            energyKwh={session.energyKwh}
            powerKw={session.powerKw}
            waiting={session.readingAt === null}
            live={!stale}
          />
        </div>

        {/* The four figures a guest asked for, each in its own cell so none
            depends on reading the ring: SOC, current, energy and power. */}
        <div className="relative grid grid-cols-2 divide-x divide-white/8 border-t border-white/8">
          <Reading label="SOC" value={session.soc === null ? "—" : session.soc.toFixed(0)} unit={session.soc === null ? undefined : "%"} />
          <Reading label="Current" value={dash(session.currentA)} unit="A" />
        </div>
        <div className="relative grid grid-cols-2 divide-x divide-white/8 border-t border-white/8">
          <Reading label="Energy" value={en.value} unit={en.unit} />
          <Reading label="Power" value={pw.value} unit={pw.unit} />
        </div>
        <div className="relative grid grid-cols-2 divide-x divide-white/8 border-t border-white/8">
          <Reading label="Voltage" value={dash(session.voltageV)} unit="V" />
          <Reading label="Duration" value={clock} ticking />
        </div>
      </section>

      {/* Running cost. Stated as an estimate: the bill is worked out from the
          charger's final reading when the session closes. */}
      <div
        className="surface rise mt-4 flex items-center justify-between rounded-[20px] border border-white/70 bg-white/[0.93] px-5 py-4 shadow-[0_14px_36px_rgba(0,0,0,0.22)]"
        style={{ "--index": 2 } as React.CSSProperties}
      >
        <div>
          <div className="text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
            Cost so far
          </div>
          <div className="mt-0.5 text-[0.75rem] text-[var(--color-ink-muted)]">{rm(ratePerKwh)} / kWh</div>
        </div>
        <div className="tnum text-[1.75rem] font-bold leading-none text-[var(--color-ink)]">
          {rm(priceFor(session.energyKwh, ratePerKwh))}
        </div>
      </div>

      {stale ? (
        <p className="rise mt-4 rounded-[0.5rem] bg-[var(--color-pending)] px-4 py-2.5 text-center text-[0.75rem] text-[var(--color-pending-ink)]">
          The last reading may be out of date. Your charge is unaffected.
        </p>
      ) : null}

      <div className="rise mt-7" style={{ "--index": 2 } as React.CSSProperties}>
        <StopChargeButton transactionRef={session.transactionRef} />
        <p className="mt-3 text-center text-[0.75rem] text-[var(--color-ink-muted)]">
          The cable unlocks a few seconds after the charger confirms. You will see
          the total and how to pay straight after.
        </p>
      </div>
    </div>
  );
}
