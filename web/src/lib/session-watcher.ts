import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { isPlagsiniLive } from "@/lib/env";
import { getSession } from "@/lib/plagsini";
import { closeSession, isOurSession, readLive } from "@/lib/charging";
import { chargerLinks } from "@/lib/chargers";
import { STILL_CHARGING, hasEnded } from "@/lib/session-end";

/**
 * Noticing that a charge has ended, without anyone watching.
 *
 * The live screen polls while it is open, but a guest who plugs in, locks the
 * phone and walks away leaves nothing polling. When the car fills up or the
 * guest unplugs at the charger, this is what closes the row and works out the
 * bill, so the receipt is ready the next time they open the app and the bay
 * stops reading as busy.
 *
 * It does not replace `closeStaleSessions`. That handles sessions PlagSini has
 * forgotten or never knew about; this handles the ones it answers for.
 */

/** How often to ask. Low enough to feel prompt, high enough to be unnoticed. */
const DEFAULT_INTERVAL_MS = 30_000;

/** Simulated sessions are declared finished at this state of charge. */
const DEMO_FINISH_SOC = 95;

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

type Finished = {
  finished: boolean;
  energyKwh: number | null;
  soc: number | null;
  peakKw: number | null;
  stopReason: string | null;
};

/**
 * When each session was first seen closed without a StopTransaction, by
 * transaction ref. In memory: a restart only makes the wait start again.
 */
const closedSince = new Map<string, number>();

/**
 * Ask the platform whether one session is over.
 *
 * PlagSini moves a session through active -> stopping -> completed, and sets
 * stop_time when the charger reports the transaction closed. A status we have
 * not seen before must never be read as "finished", and a stop_time without
 * "completed" is believed only as far as lib/session-end.ts allows.
 */
async function checkRemote(transactionRef: string, startedAt: Date, chargerId: string): Promise<Finished | null> {
  try {
    const res = await getSession(transactionRef);
    const t = res.transaction as Record<string, unknown>;
    const s = (t.charging_session ?? t.session ?? {}) as Record<string, unknown>;

    // The platform has been seen answering with a different session on the
    // same charger, already finished. Believing it ends a live charge.
    if (!isOurSession(s.start_time, startedAt)) {
      console.warn(
        `[watcher] ${transactionRef}: platform described a session starting ${String(
          s.start_time,
        )}, which is not ours; ignoring this poll`,
      );
      return null;
    }

    const status = typeof s.status === "string" ? s.status.toLowerCase() : null;
    // A stop_time without "completed" is a guess (see lib/session-end.ts):
    // time how long it has lasted and ask the charger before believing it.
    const guessed = Boolean(s.stop_time) && status !== "completed";
    const now = Date.now();
    const since = guessed ? (closedSince.get(transactionRef) ?? now) : null;
    if (since === null) closedSince.delete(transactionRef);
    else closedSince.set(transactionRef, since);
    const link = guessed ? (await chargerLinks())?.get(chargerId) : undefined;
    const finished = hasEnded({
      status,
      hasStopTime: Boolean(s.stop_time),
      closedForMs: since === null ? 0 : now - since,
      chargerCharging: link ? Boolean(link.online && STILL_CHARGING.has(link.availability)) : null,
    });
    if (finished) closedSince.delete(transactionRef);
    else if (guessed) {
      console.warn(
        `[watcher] ${transactionRef}: platform shows it ${status ?? "closed"} without a stop from the charger; waiting before believing it`,
      );
    }
    const num = (v: unknown) => (typeof v === "number" ? v : null);

    return {
      finished,
      energyKwh: num(s.energy_consumed_kwh),
      soc: num(s.soc),
      peakKw: num(s.peak_power_kw) ?? num(s.power_kw),
      stopReason: typeof s.stop_reason === "string" ? s.stop_reason : null,
    };
  } catch {
    // Unreachable platform is not a finished session. Guessing would close a
    // live session out from under someone still charging.
    return null;
  }
}

/** The same question for a simulated session, where nothing external ends it. */
async function checkSimulated(
  transactionRef: string,
  startedAt: Date,
  chargerId: string,
): Promise<Finished | null> {
  const live = await readLive(transactionRef, startedAt, chargerId);
  if (!live) return null;
  return {
    finished: (live.soc ?? 0) >= DEMO_FINISH_SOC,
    energyKwh: live.energyKwh,
    soc: live.soc,
    peakKw: live.powerKw,
    stopReason: "Simulated session reached target",
  };
}

/** One pass over every open session. Never throws. Returns how many it closed. */
export async function sweepOnce(): Promise<number> {
  const demo = !isPlagsiniLive();

  let open;
  try {
    open = await db
      .select()
      .from(chargeSessions)
      .where(eq(chargeSessions.status, "active"));
  } catch (err) {
    console.error("[watcher] could not read open sessions:", err);
    return 0;
  }

  let closed = 0;
  for (const row of open) {
    // A claim placeholder has no platform session behind it yet.
    if (row.transactionRef.startsWith("CLAIM-")) continue;

    let result: Finished | null;
    try {
      result = demo
        ? await checkSimulated(row.transactionRef, row.startedAt, row.chargerId)
        : await checkRemote(row.transactionRef, row.startedAt, row.chargerId);
    } catch (err) {
      console.error(`[watcher] check failed for ${row.transactionRef}:`, err);
      continue;
    }
    if (!result?.finished) continue;

    try {
      const done = await closeSession(row, {
        status: "completed",
        energyKwh: result.energyKwh,
        peakKw: result.peakKw,
        soc: result.soc,
        stopReason: result.stopReason ?? "Ended at the charger",
        byWatcher: true,
      });
      if (done) closed += 1;
    } catch (err) {
      console.error(`[watcher] could not close session ${row.id}:`, err);
    }
  }
  return closed;
}

/**
 * Start the background loop. Safe to call more than once; only the first call
 * does anything, which matters because a dev server re-runs this on reload.
 */
export function startSessionWatcher(): void {
  if (timer) return;

  const configured = Number(process.env.WATCHER_INTERVAL_MS);
  const interval =
    Number.isFinite(configured) && configured >= 5_000 ? configured : DEFAULT_INTERVAL_MS;

  const tick = async () => {
    // Skip rather than queue: stacking requests onto a slow platform is the
    // wrong response to it being slow.
    if (running) return;
    running = true;
    try {
      await sweepOnce();
    } catch (err) {
      console.error("[watcher] sweep threw:", err);
    } finally {
      running = false;
    }
  };

  timer = setInterval(tick, interval);
  timer.unref?.();
  console.log(`[watcher] started, every ${Math.round(interval / 1000)}s`);
}
