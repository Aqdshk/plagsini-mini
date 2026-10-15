/**
 * Whether a charge the platform describes has really ended.
 *
 * "completed" means the charger sent StopTransaction, and that is the end. A
 * stop_time under any other status is the platform's own guess: it closes a
 * session as "interrupted" whenever a charger reconnects with a
 * BootNotification, and AION chargers do that mid-charge several times a day.
 *
 * Checking that the charger has stopped charging was not enough on its own.
 * On reconnect the platform also resets the charger to "available" until the
 * charger reports again. On 2026-10-15 this app asked in the three seconds
 * between, saw a closed session on an idle charger, and ended a live charge;
 * the charger said "Charging" five seconds later and the platform reopened the
 * session after 37. So a guessed end is believed only once it has lasted
 * INTERRUPT_GRACE_MS and the charger is still not charging.
 *
 * Kept free of React and of anything server-only so it can be reasoned about,
 * and checked, on its own.
 */

/** Connector states in which energy can still be flowing. */
export const STILL_CHARGING = new Set(["charging", "suspendedev", "suspendedevse"]);

/**
 * How long a session must stay closed without a StopTransaction before it is
 * believed. The platform reopens one on the charger's next meter reading,
 * normally within a minute; a session that has not come back in three is gone.
 */
export const INTERRUPT_GRACE_MS = 3 * 60_000;

export function hasEnded(input: {
  /** The platform's status for the session, lower case. */
  status: string | null;
  /** Whether the platform has set a stop_time. */
  hasStopTime: boolean;
  /** How long this app has seen it closed without a StopTransaction. */
  closedForMs: number;
  /** Whether the charger says it is charging; null when it cannot be asked. */
  chargerCharging: boolean | null;
}): boolean {
  if (input.status === "completed") return true;
  if (!input.hasStopTime) return false;
  if (input.chargerCharging) return false;
  return input.closedForMs >= INTERRUPT_GRACE_MS;
}
