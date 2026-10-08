/**
 * What to tell someone whose charge is running but taking no power.
 *
 * Without this the live screen showed a clock ticking over figures stuck at
 * zero, with "Connected, idle" and no hint of what to do. On 2026-10-07 a
 * charge started with the cable left in from the one before sat like that for
 * ten minutes: the charger was offering power and the car took none until the
 * cable was pulled out and put back.
 *
 * Kept free of React and of anything server-only so it can be reasoned about,
 * and checked, on its own.
 */

/** Who has paused the charge: the car, the charger, or nobody. */
export type PausedBy = "ev" | "evse" | null;

export type PauseNotice = { title: string; body: string };

/**
 * A pause is normal for a few seconds at the start of every charge and
 * whenever a car balances its battery, so nothing is said until it has
 * lasted this long.
 */
export const PAUSE_GRACE_MS = 60_000;

export function pauseNotice(input: {
  pausedBy: PausedBy;
  /** How long this screen has seen the charge paused. */
  pausedForMs: number;
  /** How long ago the charge started. */
  sessionAgeMs: number;
  /** Energy delivered so far. */
  energyKwh: number;
  /** Whether power is flowing right now. */
  flowing: boolean;
  /** Whether the readings are out of date, in which case nothing can be said. */
  stale: boolean;
}): PauseNotice | null {
  const { pausedBy, pausedForMs, sessionAgeMs, energyKwh, flowing, stale } = input;
  if (!pausedBy || flowing || stale) return null;

  // The car has taken nothing since the charge began. The start time is known
  // exactly, so this does not wait on how long the screen has been open.
  if (pausedBy === "ev" && energyKwh < 0.005) {
    if (sessionAgeMs < PAUSE_GRACE_MS) return null;
    return {
      title: "Your car is not taking power",
      body: "The charger is ready, but the car has not started charging. Tap Stop charging, unplug the cable, plug it in again and start a new charge. If it still does not start, check the charging settings in your car.",
    };
  }

  if (pausedForMs < PAUSE_GRACE_MS) return null;

  if (pausedBy === "ev") {
    return {
      title: "Your car has stopped taking power",
      body: "The battery may be full, or the car may be set to stop at a limit. You can stop the charge and unplug.",
    };
  }
  return {
    title: "The charger has paused",
    body: "The charger is holding back power for now. It should carry on by itself. If it does not, stop the charge and start again.",
  };
}
