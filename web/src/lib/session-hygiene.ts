import "server-only";
import { and, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { isPlagsiniLive } from "@/lib/env";
import { stopCharging } from "@/lib/plagsini";

/**
 * Closing sessions nobody ever stopped.
 *
 * The app allows one active session per person, which is the right rule and
 * also the trap: someone who drives off without pressing stop is locked out of
 * charging forever, and their bay reads as busy to everyone else. Nothing in
 * the app would ever clear it.
 *
 * There is no scheduler here on purpose. A cron container is a second thing to
 * deploy, monitor and forget about, for a job that only matters at the moment
 * someone reads the data. So the sweep runs lazily: any read that could be
 * misled by a stale row triggers it first.
 *
 * Lives in its own module because both the bay list and the charging service
 * need it, and importing one from the other would be a cycle.
 */

/** Longer than any plausible charge, short enough to free the bay next morning. */
const MAX_SESSION_HOURS = 12;

export async function closeStaleSessions(): Promise<number> {
  const cutoff = new Date(Date.now() - MAX_SESSION_HOURS * 3_600_000);

  const stale = await db
    .select()
    .from(chargeSessions)
    .where(and(eq(chargeSessions.status, "active"), lt(chargeSessions.startedAt, cutoff)));

  if (stale.length === 0) return 0;

  for (const row of stale) {
    // Ask the platform to stop it too. It has almost certainly ended already,
    // but if the charger really is still delivering after twelve hours we
    // would rather stop it than leave it running.
    let reason = `Auto-closed after ${MAX_SESSION_HOURS}h`;
    if (isPlagsiniLive()) {
      try {
        await stopCharging({
          transactionRef: row.transactionRef,
          customerId: String(row.staffId),
        });
      } catch {
        reason = `Auto-closed after ${MAX_SESSION_HOURS}h, remote stop failed`;
      }
    }

    // Energy is left null rather than guessed. A made-up figure would flow
    // straight into the management report and be indistinguishable from a
    // measured one.
    await db
      .update(chargeSessions)
      .set({
        status: "expired",
        endedAt: new Date(),
        durationSec: Math.round((Date.now() - row.startedAt.getTime()) / 1000),
        stopReason: reason,
      })
      .where(eq(chargeSessions.id, row.id));
  }

  return stale.length;
}
