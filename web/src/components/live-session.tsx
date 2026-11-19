"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SocRing } from "@/components/soc-ring";
import { StopChargeButton } from "@/components/charge-buttons";
import type { LiveSession } from "@/lib/data";
import type { ChargePause } from "@/lib/chargers";
import { pauseNotice } from "@/lib/pause-notice";
import { priceFor, rm } from "@/lib/money";
import { PAYMENT_ENABLED } from "@/lib/payment";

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

const ICONS = {
  soc: "M7 6h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM21 10v4M8 10v4M11 10v4",
  current: "M3 12h4l3-7 4 14 3-7h4",
  energy: "M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z",
  power: "M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0",
};

/**
 * One of the four figures a guest watches. Each has its own tile, icon and
 * big mono number, so SOC, current, energy and power can be read at arm's
 * length without decoding a dial.
 */
function Metric({
  label,
  value,
  unit,
  icon,
  accent = false,
  ticking = false,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: string;
  accent?: boolean;
  /** A value that moves on its own, so server and client text differ by design. */
  ticking?: boolean;
}) {
  return (
    <div
      className={`rounded-[22px] px-4 py-4 ${accent ? "neu-inset" : "neu"}`}
    >
      <div className="flex items-center gap-1.5 text-[var(--color-ink-muted)]">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden className="text-[var(--color-volt-deep)]">
          <path d={icon} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-[0.6875rem] font-bold uppercase tracking-[0.1em]">{label}</span>
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span
          suppressHydrationWarning={ticking}
          className={`tnum font-mono text-[1.75rem] font-semibold leading-none tracking-[-0.02em] ${accent ? "text-[var(--color-volt-deep)]" : "text-[var(--color-ink)]"}`}
        >
          {value}
        </span>
        {unit ? <span className="text-[0.8125rem] font-semibold text-[var(--color-ink-muted)]">{unit}</span> : null}
      </div>
    </div>
  );
}

/** Energy at `at`, running `powerKw` forward from `base`, at most a minute. */
function projectKwh(base: { kwh: number; at: number }, powerKw: number, at: number): number {
  const ms = Math.min(60_000, Math.max(0, at - base.at));
  return base.kwh + (Math.max(0, powerKw) * ms) / 3_600_000;
}

export function LiveSessionView({
  initial,
  demo,
  ratePerKwh,
  initialPause,
}: {
  initial: LiveSession;
  demo: boolean;
  /** Whether the car or the charger had paused the charge when the page loaded. */
  initialPause: ChargePause;
  /** RM per kWh agreed at start, for the running cost. */
  ratePerKwh: number;
}) {
  const router = useRouter();
  const [session, setSession] = useState(initial);
  const [clock, setClock] = useState(() => elapsed(initial.startedAt));
  const [stale, setStale] = useState(false);
  // Who has paused the charge, and since when this screen has seen it paused.
  const [pause, setPause] = useState<{ by: "ev" | "evse"; since: number } | null>(() =>
    initialPause ? { by: initialPause, since: Date.now() } : null,
  );
  const [age, setAge] = useState<string | null>(null);
  // When the figures on screen arrived, and the clock the running total is
  // projected against. See `liveKwh` below.
  const [base, setBase] = useState(() => ({ kwh: initial.energyKwh, at: Date.now() }));
  const [now, setNow] = useState(() => Date.now());

  // The duration ticks locally every second so it never looks frozen, while the
  // telemetry refreshes on the slower poll below. Polling every second would
  // multiply load on PlagSini for nothing: OCPP MeterValues arrive every few
  // seconds at best.
  useEffect(() => {
    const t = setInterval(() => {
      setClock(elapsed(session.startedAt));
      // Ages the last reading without asking the platform again.
      setAge(readingAge(session.readingAt));
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(t);
  }, [session.startedAt, session.readingAt]);

  useEffect(() => {
    let cancelled = false;

    let lastPower = session.powerKw;

    async function poll() {
      try {
        const res = await fetch(`/api/session/${session.transactionRef}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { status: string; live: LiveSession | null; pause?: ChargePause };
        if (cancelled) return;

        if (data.status !== "active") {
          // Stopped at the charger, or the car is full. Straight to the bill.
          // Replace rather than push: a finished session is not a page to go
          // back to.
          router.replace(`/receipt/${encodeURIComponent(session.transactionRef)}`);
          return;
        }
        if (data.live) {
          const next = data.live;
          const at = Date.now();
          // Carry on from whichever is further along: the new reading, or
          // where the projection had already got to. The total on screen
          // must never count backwards in front of the guest.
          setBase((prev) => ({ kwh: Math.max(next.energyKwh, projectKwh(prev, lastPower, at)), at }));
          lastPower = next.powerKw;
          setSession(next);
          setStale(false);
          // Keep the moment the pause was first seen while it lasts, so the
          // notice below can wait before it speaks.
          const by = data.pause ?? null;
          setPause((prev) => (by ? (prev?.by === by ? prev : { by, since: Date.now() }) : null));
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
    // session.powerKw only seeds lastPower; the poll keeps it current after.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // 1 W rather than 100 W. This charger reports an exact 0 W when idle and a
  // steady 9 W with a phone on the test rig, so anything above a watt is a real
  // load. The old 100 W floor was picked for cars and hid every small one,
  // leaving the dial dead while energy was genuinely accumulating.
  const flowing = !stale && session.powerKw > 0.001;

  // Running but taking no power: say what to do, rather than show a ticking
  // clock over zeros. See lib/pause-notice.ts.
  const notice = pauseNotice({
    pausedBy: pause?.by ?? null,
    pausedForMs: pause ? now - pause.since : 0,
    sessionAgeMs: now - new Date(session.startedAt).getTime(),
    energyKwh: base.kwh,
    flowing,
    stale,
  });

  /**
   * Energy, and so the bill, counting up every second.
   *
   * The charger reports only every few seconds to a minute, so the total would
   * otherwise jump in steps and sit still in between, which is exactly when a
   * guest watching the money wonders if it is working. Between readings the
   * last reported power is integrated forward, at most a minute's worth, and
   * the next real reading takes over. The figure never runs backwards on
   * screen, and the bill itself is always worked out from the charger's own
   * final reading, never from this.
   */
  const liveKwh = flowing ? projectKwh(base, session.powerKw, now) : base.kwh;

  const en = energy(liveKwh);
  const liveCost = priceFor(liveKwh, ratePerKwh);

  const status = stale ? "Reconnecting" : flowing ? "Charging" : pause ? "Paused" : "Connected, idle";

  return (
    <div className="app-panel mx-auto max-w-lg px-5 pb-12 pt-6">
      {/* Leaving does not stop the charge; the dashboard banner leads back. */}
      <Link
        href="/"
        className="neu-sm neu-press rise mb-5 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[0.8125rem] font-semibold text-[var(--color-ink-soft)]"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        All chargers
      </Link>
      <header className="rise flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[0.8125rem] font-semibold text-[var(--color-ink-muted)]">
            {session.chargerName}
          </p>
          <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] text-[var(--color-ink)]">
            {flowing ? "Charging…" : stale ? "Reconnecting" : "Connected"}
          </h1>
        </div>
        <span
          className={`neu-sm inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.75rem] font-semibold ${
            stale
              ? "text-[var(--color-pending-ink)]"
              : flowing
                ? "text-[var(--color-charging-ink)]"
                : "text-[var(--color-ink-soft)]"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              stale ? "bg-[#d97706]" : flowing ? "live-dot bg-[#7fb532]" : "bg-[#a8a4a5]"
            }`}
          />
          {status}
        </span>
      </header>

      {/* The ring, on its own card, with the running cost directly under it:
          "how full" and "how much" are the two questions a guest has. */}
      <section
        className="neu-lg rise relative mt-6 rounded-[32px] px-5 pb-5 pt-6"
        style={{ "--index": 1 } as React.CSSProperties}
      >
        {/* The gauge sits in a moulded well: a groove for the arc to run in
            and a raised dial for the readout, both centred on the ring. */}
        <div className="relative mx-auto w-full max-w-[16rem]">
          <div aria-hidden className="neu-inset absolute left-1/2 top-1/2 aspect-square w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full" />
          <div aria-hidden className="neu absolute left-1/2 top-1/2 aspect-square w-[58%] -translate-x-1/2 -translate-y-1/2 rounded-full" />
        <SocRing
          soc={session.soc}
          energyKwh={session.energyKwh}
          powerKw={session.powerKw}
          waiting={session.readingAt === null}
          live={!stale}
        />
        </div>

        {/* The running total. Dark, big and ticking, because "how much am I
            spending" is what a guest paying out of pocket keeps glancing at. */}
        <div className="neu-inset relative mt-5 rounded-[24px] px-5 pb-4 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
              Total so far
            </span>
            {flowing ? (
              <span className="inline-flex items-center gap-1.5 text-[0.6875rem] font-semibold text-[var(--color-volt-deep)]">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-[var(--color-volt)]" />
                Live
              </span>
            ) : null}
          </div>
          <div
            suppressHydrationWarning
            className="tnum mt-1 font-mono text-[2.75rem] font-bold leading-none tracking-[-0.03em] text-[var(--color-volt-deep)]"
          >
            {rm(liveCost)}
          </div>
          <div suppressHydrationWarning className="tnum mt-2 font-mono text-[0.75rem] text-[var(--color-ink-muted)]">
            {liveKwh.toFixed(3)} kWh × {rm(ratePerKwh)}
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between px-1 text-[0.75rem] text-[var(--color-ink-muted)]">
          <span>
            Duration <span suppressHydrationWarning className="tnum font-mono font-semibold text-[var(--color-ink-soft)]">{clock}</span>
          </span>
          <span className="flex items-center gap-2">
            {age ? <span>Reading {age}</span> : null}
            {demo ? (
              <span className="neu-inset-sm rounded-full px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--color-pending-ink)]">
                Simulated
              </span>
            ) : null}
          </span>
        </div>
      </section>

      <div className="rise mt-7 grid grid-cols-2 gap-4" style={{ "--index": 2 } as React.CSSProperties}>
        <Metric
          label="SOC"
          value={session.soc === null ? "—" : session.soc.toFixed(0)}
          unit={session.soc === null ? undefined : "%"}
          icon={ICONS.soc}
        />
        <Metric label="Current" value={dash(session.currentA)} unit="A" icon={ICONS.current} />
        <Metric label="Energy" value={en.value} unit={en.unit} icon={ICONS.energy} accent ticking />
        <Metric label="Power" value={pw.value} unit={pw.unit} icon={ICONS.power} />
      </div>
      <p className="rise mt-2 text-center text-[0.75rem] text-[var(--color-ink-muted)]">
        Voltage <span className="tnum font-mono font-semibold text-[var(--color-ink-soft)]">{dash(session.voltageV)} V</span>
      </p>

      {notice ? (
        <div role="status" className="neu-inset-sm rise mt-4 rounded-[14px] px-4 py-3.5">
          <div className="text-[0.875rem] font-bold text-[var(--color-pending-ink)]">{notice.title}</div>
          <p className="mt-1 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">{notice.body}</p>
        </div>
      ) : null}

      {stale ? (
        <p className="neu-inset-sm rise mt-4 rounded-[14px] px-4 py-2.5 text-center text-[0.75rem] text-[var(--color-pending-ink)]">
          The last reading may be out of date. Your charge is unaffected.
        </p>
      ) : null}

      <div className="rise mt-8" style={{ "--index": 3 } as React.CSSProperties}>
        <StopChargeButton transactionRef={session.transactionRef} />
        <p className="mt-3 text-center text-[0.75rem] leading-[1.5] text-[var(--color-ink-muted)]">
          The cable unlocks a few seconds after the charger confirms.
          {PAYMENT_ENABLED ? " You will see the total and how to pay straight after." : " You will see the total straight after."}
        </p>
      </div>
    </div>
  );
}
