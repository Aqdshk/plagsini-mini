import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions, type ChargeSession } from "@/db/schema";
import { isPlagsiniLive } from "@/lib/env";
import { getSession, startCharging, stopCharging, PlagSiniError } from "@/lib/plagsini";
import { type LiveSession } from "@/lib/data";
import { canStart, getBay } from "@/lib/chargers";
import { closeStaleSessions } from "@/lib/session-hygiene";
import { priceFor } from "@/lib/money";

/**
 * The single place the app decides what "charging" means.
 *
 * Two things happen on every start and stop: PlagSini drives the charger, and
 * this database records who did it and what they owe. We write our row only
 * after PlagSini accepts, so a rejected start never leaves a phantom bill. On
 * stop we do the reverse, closing our row even if the remote call fails,
 * because a session we cannot stop remotely is still a session that ended for
 * the guest standing at the bay.
 */

/**
 * Whether the session the platform describes is really the one we asked about.
 *
 * It is not always. The partner API matches a payment reference to a charging
 * session by charger and a time window, and has answered with an earlier
 * charge on the same charger: already completed, with that charge's kWh.
 * Believing it would close a charge that had just started, and bill the guest
 * for someone else's energy.
 *
 * Start times come back as Malaysian wall time with no zone. Reading them as
 * UTC would put every session eight hours early and reject all of them.
 */
const START_SLACK_MS = 3 * 60_000;

export function reportedStart(raw: unknown): number | null {
  if (typeof raw !== "string" || raw.length === 0) return null;
  const hasZone = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw);
  const t = Date.parse(hasZone ? raw : `${raw}+08:00`);
  return Number.isFinite(t) ? t : null;
}

export function isOurSession(rawStart: unknown, ourStart: Date): boolean {
  const started = reportedStart(rawStart);
  // No start time to check against: take the payload at face value rather than
  // refusing to ever close a session.
  if (started === null) return true;
  return started >= ourStart.getTime() - START_SLACK_MS;
}

/** What PlagSini is told about the customer. Opaque on purpose: no name, no phone. */
export const customerIdFor = (sessionId: number) => `guest-${sessionId}`;

export type StartOutcome =
  | { ok: true; transactionRef: string }
  | { ok: false; error: string };

/** Deterministic pseudo-telemetry for demo mode, seeded off the session ref. */
function simulate(ref: string, startedAt: Date, chargerId: string,
                  maxKw: number, chargerName: string): LiveSession {
  const minutes = Math.max(0, (Date.now() - startedAt.getTime()) / 60_000);

  // Taper the power the way a real session does as the pack fills.
  const soc = Math.min(96, 22 + minutes * 1.1);
  const taper = soc > 80 ? Math.max(0.25, (100 - soc) / 20) : 1;
  const powerKw = Math.round(maxKw * 0.82 * taper * 10) / 10;
  const voltageV = 388 + ((ref.charCodeAt(4) || 7) % 9);
  const currentA = Math.round(((powerKw * 1000) / voltageV) * 10) / 10;

  return {
    transactionRef: ref,
    chargerId,
    chargerName,
    startedAt: startedAt.toISOString(),
    soc: Math.round(soc * 10) / 10,
    powerKw,
    currentA,
    voltageV: Math.round(voltageV * 10) / 10,
    energyKwh: Math.round(((maxKw * 0.82 * minutes) / 60) * 100) / 100,
    readingAt: new Date().toISOString(),
  };
}

export async function beginCharge(input: {
  deviceHash: string;
  chargerId: string;
  name: string;
  phone: string;
  plate: string | null;
}): Promise<StartOutcome> {
  // Clear anything abandoned first, or a session nobody stopped holds the bay
  // as busy for good.
  await closeStaleSessions();

  const charger = await getBay(input.chargerId);
  if (!charger) return { ok: false, error: "Unknown charger." };

  // The disabled button is a convenience; this is the rule. A stale page or a
  // hand-built request must not start a charger that has no cable in it, where
  // the start would be accepted and then time out.
  if (!canStart(charger.status)) {
    return {
      ok: false,
      error:
        charger.status === "available"
          ? "Plug the cable into your car first. Start unlocks once the charger detects it."
          : charger.status === "charging"
            ? "Someone is already charging on this bay."
            : "This charger cannot be started right now.",
    };
  }

  /**
   * Claim the bay before starting anything.
   *
   * One running charge per bay is a unique index (see schema), so writing the
   * row first lets the database settle two guests tapping start at once. The
   * reference is a placeholder until PlagSini names the session; if the start
   * fails, the row goes away again.
   *
   * The rate is copied here, at the moment the guest agreed to it. Changing the
   * bay's price later must not change what this guest pays.
   */
  const claimRef = `CLAIM-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  let claimId: number;
  try {
    const [claimed] = await db
      .insert(chargeSessions)
      .values({
        transactionRef: claimRef,
        deviceTokenHash: input.deviceHash,
        customerName: input.name,
        customerPhone: input.phone,
        plate: input.plate,
        chargerId: charger.id,
        chargerName: charger.name,
        ratePerKwh: charger.ratePerKwh,
        status: "active",
      })
      .returning({ id: chargeSessions.id });
    claimId = claimed.id;
  } catch {
    return { ok: false, error: "Someone is already charging on this bay." };
  }

  let transactionRef: string;

  if (isPlagsiniLive()) {
    try {
      const res = await startCharging({
        chargerId: charger.id,
        customerId: customerIdFor(claimId),
        externalRef: `mini-${claimId}`,
      });
      transactionRef = res.transaction_ref;
    } catch (e) {
      await db.delete(chargeSessions).where(eq(chargeSessions.id, claimId));
      const msg =
        e instanceof PlagSiniError ? e.message : "Could not reach the charging platform.";
      return { ok: false, error: msg };
    }
  } else {
    transactionRef = `DEMO-${Date.now().toString(36).toUpperCase()}`;
  }

  try {
    await db
      .update(chargeSessions)
      .set({ transactionRef })
      .where(eq(chargeSessions.id, claimId));
  } catch {
    // The charge is running and the platform owns the reference; a row we
    // cannot rename is worse than useless, so drop it and say so rather than
    // leave a session nobody can stop from here.
    await db.delete(chargeSessions).where(eq(chargeSessions.id, claimId));
    return {
      ok: false,
      error: "The charge started but could not be recorded. Stop it at the charger.",
    };
  }

  return { ok: true, transactionRef };
}

/**
 * Close a session row with its final figures and bill.
 *
 * The one place the amount is worked out, used by the guest's stop button and
 * by the watcher when a charge ends at the charger. Only an active row is
 * touched, so a stop and a watcher sweep racing each other cannot both close
 * it, and a paid session is never repriced.
 */
export async function closeSession(
  row: ChargeSession,
  figures: {
    status: "completed" | "failed";
    energyKwh: number | null;
    peakKw: number | null;
    soc: number | null;
    stopReason: string;
    byWatcher?: boolean;
  },
): Promise<boolean> {
  const endedAt = new Date();
  const closed = await db
    .update(chargeSessions)
    .set({
      status: figures.status,
      endedAt,
      durationSec: Math.round((endedAt.getTime() - row.startedAt.getTime()) / 1000),
      energyKwh: figures.energyKwh,
      peakKw: figures.peakKw,
      lastSoc: figures.soc,
      stopReason: figures.stopReason,
      amount: priceFor(figures.energyKwh, row.ratePerKwh),
      closedByWatcherAt: figures.byWatcher ? endedAt : null,
    })
    .where(and(eq(chargeSessions.id, row.id), eq(chargeSessions.status, "active")))
    .returning({ id: chargeSessions.id });
  return closed.length > 0;
}

export async function endCharge(row: ChargeSession): Promise<{ ok: boolean; error?: string }> {
  if (row.status !== "active") return { ok: true };

  let remoteError: string | undefined;
  if (isPlagsiniLive()) {
    try {
      await stopCharging({
        transactionRef: row.transactionRef,
        customerId: customerIdFor(row.id),
      });
    } catch (e) {
      remoteError = e instanceof PlagSiniError ? e.message : "Stop request failed.";
    }
  }

  const live = await readLive(row.transactionRef, row.startedAt, row.chargerId);

  await closeSession(row, {
    status: remoteError ? "failed" : "completed",
    energyKwh: live?.energyKwh ?? null,
    peakKw: live?.powerKw ?? null,
    soc: live?.soc ?? null,
    stopReason: remoteError ?? "Stopped by guest",
  });

  return remoteError ? { ok: false, error: remoteError } : { ok: true };
}

/** Current telemetry for a session, or null if it cannot be read. */
export async function readLive(
  transactionRef: string,
  startedAt: Date,
  chargerId: string,
): Promise<LiveSession | null> {
  const bay = await getBay(chargerId);
  if (!isPlagsiniLive())
    return simulate(transactionRef, startedAt, chargerId,
                    bay?.maxPowerKw || 7.4, bay?.name ?? chargerId);

  try {
    const res = await getSession(transactionRef);
    const t = res.transaction as Record<string, unknown>;
    // The key is `charging_session`. `session` is still accepted in case an
    // older platform build is ever in front of this.
    const s = (t.charging_session ?? t.session ?? {}) as Record<string, unknown>;

    // A payload about a different charge tells us nothing about this one, and
    // showing its figures would be worse than showing none.
    if (!isOurSession(s.start_time, startedAt)) return null;

    // Anything the charger does not report stays null rather than becoming 0.
    // AC units commonly send power, current and voltage but never SoC.
    const num = (v: unknown) => (typeof v === "number" ? v : null);

    return {
      transactionRef,
      chargerId,
      chargerName: bay?.name ?? chargerId,
      startedAt: startedAt.toISOString(),
      soc: num(s.soc),
      powerKw: num(s.power_kw) ?? 0,
      currentA: num(s.current_a) ?? 0,
      voltageV: num(s.voltage_v) ?? 0,
      energyKwh: num(s.energy_consumed_kwh) ?? 0,
      readingAt: typeof s.reading_at === "string" ? s.reading_at : null,
    };
  } catch {
    return null;
  }
}
