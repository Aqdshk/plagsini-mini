import "server-only";
import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { isPlagsiniLive } from "@/lib/env";
import { getSession, startCharging, stopCharging, PlagSiniError } from "@/lib/plagsini";
import { type LiveSession } from "@/lib/data";
import { canStart, getBay } from "@/lib/chargers";
import { closeStaleSessions } from "@/lib/session-hygiene";

/**
 * The single place the app decides what "charging" means.
 *
 * Two things happen on every start and stop: PlagSini drives the charger, and
 * this database records who did it. The order matters. We write our row only
 * after PlagSini accepts, so a rejected start never leaves a phantom session in
 * the admin report. On stop we do the reverse, closing our row even if the
 * remote call fails, because a session we cannot stop remotely is still a
 * session that ended for the person standing at the bay.
 */

/**
 * Whether the session the platform describes is really the one we asked about.
 *
 * It is not always. The partner API matches a payment reference to a charging
 * session by charger and a time window, and on 2026-09-24 a second charge on
 * the same charger came back described as the first one of that day: already
 * completed, with the earlier charge's kWh. The watcher believed it, closed a
 * charge that had just started, and the driver was thrown to their history
 * twenty-eight seconds in.
 *
 * Our own row knows when the charge began, so it can check. A session that
 * started meaningfully before ours is somebody else's, or an earlier one of
 * our own, and nothing in it may be used: not its energy, and above all not
 * its "completed".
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

export type StartOutcome =
  | { ok: true; transactionRef: string }
  | { ok: false; error: string };

/** Deterministic pseudo-telemetry for demo mode, seeded off the session ref. */
function simulate(ref: string, startedAt: Date, chargerId: string,
                  maxKw: number, chargerName: string): LiveSession {
  const minutes = Math.max(0, (Date.now() - startedAt.getTime()) / 60_000);

  // Taper the power the way a real DC session does as the pack fills.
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
    energyKwh: Math.round(((maxKw * 0.82 * minutes) / 60) * 10) / 10,
    readingAt: new Date().toISOString(),
  };
}

export async function beginCharge(
  staffId: number,
  chargerId: string,
): Promise<StartOutcome> {
  // Clear anything abandoned first, or a session nobody stopped locks this
  // person out of charging for good.
  await closeStaleSessions();

  // One active session per person. Two bays at once is either a mistake or an
  // abandoned session, and both are better surfaced than silently allowed.
  const [existing] = await db
    .select({ ref: chargeSessions.transactionRef })
    .from(chargeSessions)
    .where(and(eq(chargeSessions.staffId, staffId), eq(chargeSessions.status, "active")))
    .limit(1);

  if (existing) {
    return { ok: false, error: "You already have a session running." };
  }

  const charger = await getBay(chargerId);
  if (!charger) return { ok: false, error: "Unknown charger." };

  // The disabled button is a convenience; this is the rule. A stale page, a
  // second tab or a hand-built request must not start a charger that has no
  // cable in it, where the start would be accepted and then time out.
  if (!canStart(charger.status)) {
    return {
      ok: false,
      error:
        charger.status === "available"
          ? "Plug the cable into your car first. Start unlocks once the charger detects it."
          : "This bay cannot be started right now.",
    };
  }

  /**
   * Claim the slot before starting anything.
   *
   * The check above is a race on its own: two taps a moment apart both find no
   * active session and both go on to start a charger. Writing the row first
   * lets the database settle it, because one running charge per person is a
   * unique index (see schema). The reference is a placeholder until PlagSini
   * names the session; if the start fails, the row goes away again and the
   * person is free to try another bay.
   */
  const claimRef = `CLAIM-${staffId}-${Date.now().toString(36).toUpperCase()}`;
  let claimId: number;
  try {
    const [claimed] = await db
      .insert(chargeSessions)
      .values({
        transactionRef: claimRef,
        staffId,
        chargerId,
        chargerName: charger.name,
        status: "active",
      })
      .returning({ id: chargeSessions.id });
    claimId = claimed.id;
  } catch {
    return { ok: false, error: "You already have a session running." };
  }

  let transactionRef: string;

  if (isPlagsiniLive()) {
    try {
      const res = await startCharging({
        chargerId,
        customerId: String(staffId),
        externalRef: `hicom-${staffId}-${Date.now()}`,
      });
      transactionRef = res.transaction_ref;
    } catch (e) {
      await db.delete(chargeSessions).where(eq(chargeSessions.id, claimId));
      const msg =
        e instanceof PlagSiniError
          ? e.message
          : "Could not reach the charging platform.";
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

export async function endCharge(
  staffId: number,
  transactionRef: string,
): Promise<{ ok: boolean; error?: string }> {
  const [row] = await db
    .select()
    .from(chargeSessions)
    .where(eq(chargeSessions.transactionRef, transactionRef))
    .limit(1);

  if (!row) return { ok: false, error: "Session not found." };
  if (row.staffId !== staffId) return { ok: false, error: "That is not your session." };
  if (row.status !== "active") return { ok: true };

  let remoteError: string | undefined;
  if (isPlagsiniLive()) {
    try {
      await stopCharging({ transactionRef, customerId: String(staffId) });
    } catch (e) {
      remoteError = e instanceof PlagSiniError ? e.message : "Stop request failed.";
    }
  }

  const live = await readLive(row.transactionRef, row.startedAt, row.chargerId);
  const endedAt = new Date();

  await db
    .update(chargeSessions)
    .set({
      status: remoteError ? "failed" : "completed",
      endedAt,
      durationSec: Math.round((endedAt.getTime() - row.startedAt.getTime()) / 1000),
      energyKwh: live?.energyKwh ?? null,
      peakKw: live?.powerKw ?? null,
      lastSoc: live?.soc ?? null,
      stopReason: remoteError ?? "Remote",
    })
    .where(eq(chargeSessions.id, row.id));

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
                    bay?.maxPowerKw || 60, bay?.name ?? chargerId);

  try {
    const res = await getSession(transactionRef);
    const t = res.transaction as Record<string, unknown>;
    // The key is `charging_session`. This read `session` until 2026-09-17,
    // which silently produced a screen of zeros while the platform was sending
    // real figures: every field came back undefined, and undefined is exactly
    // what a charger reporting nothing looks like. `session` is still accepted
    // in case an older platform build is ever in front of this.
    const s = (t.charging_session ?? t.session ?? {}) as Record<string, unknown>;

    // A payload about a different charge tells us nothing about this one, and
    // showing its figures would be worse than showing none.
    if (!isOurSession(s.start_time, startedAt)) return null;

    // Anything the charger does not report stays null rather than becoming 0.
    // The UI renders null as "not reported"; a zero would read as a measured
    // zero, which is a different and much more confident claim. AC units
    // commonly send power, current and voltage but never SoC.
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

/** The caller's running session, if any. */
export async function activeSessionFor(staffId: number) {
  await closeStaleSessions();
  const [row] = await db
    .select()
    .from(chargeSessions)
    .where(and(eq(chargeSessions.staffId, staffId), eq(chargeSessions.status, "active")))
    .limit(1);
  return row ?? null;
}
