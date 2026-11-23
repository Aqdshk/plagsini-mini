/**
 * Money, shared by server and client. Every price in the app goes through
 * these two, so a guest never sees one figure on the live screen and another
 * on the receipt.
 */

/** RM with two decimals, the way every price in the app is shown. */
export function rm(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `RM ${n.toFixed(2)}`;
}

/** What a charge costs, rounded to the sen. Null when energy was never measured. */
export function priceFor(energyKwh: number | null | undefined, rate: number): number | null {
  if (energyKwh === null || energyKwh === undefined || !Number.isFinite(energyKwh)) return null;
  return Math.round(energyKwh * rate * 100) / 100;
}

/**
 * RM per kWh from a form field. Accepts "0.9", "0.90" and "RM 0.90"; rejects
 * anything blank, negative or silly. Zero is allowed: a charger may be free.
 */
export function parseRate(raw: unknown): number | null {
  const text = String(raw ?? "").replace(/rm/i, "").trim();
  if (text === "") return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100) / 100;
}

/**
 * The short reference a guest types into their bank transfer, so the owner
 * can match a payment to a charge. Built from our row id, not PlagSini's
 * transaction ref, which is long and means nothing to a bank statement.
 */
export const billRef = (sessionId: number) => `PM${String(sessionId).padStart(5, "0")}`;

/** "1h 05m", "42m", or "35s" for a charge under a minute. */
export function duration(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}

/** A timestamp in Malaysian time, "25 Sep 2026, 3:04 pm". */
export function myt(d: Date | string): string {
  return new Date(d).toLocaleString("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
