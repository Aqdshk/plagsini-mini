import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { and, desc, eq, gte, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions, type ChargeSession } from "@/db/schema";

/**
 * Who a guest is, without an account.
 *
 * The first time a browser starts a charge it is given a random token in an
 * httpOnly cookie, and every session it starts records the token's hash. That
 * is what lets the same phone watch its charge, stop it, and see its bill,
 * while a guessed transaction ref shows a stranger nothing.
 *
 * Lose the cookie (another browser, cleared data) and the guest can no longer
 * see the session from the app. The charge itself is unaffected: it still
 * stops at the charger or when the car is full, and the owner still sees the
 * bill in the admin screens.
 */

const COOKIE = "mini_device";
const DAYS = 365;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Hash of this browser's device token, or null if it has never charged. */
export async function currentDeviceHash(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? hash(token) : null;
}

/**
 * This browser's device hash, minting a token first if it has none.
 * Only callable where cookies can be written: a server action or route handler.
 */
export async function ensureDeviceHash(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(COOKIE)?.value;
  if (existing) return hash(existing);

  const token = randomBytes(32).toString("hex");
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAYS * 86_400,
  });
  return hash(token);
}

/** A session, only if it was started from this browser. */
export async function sessionForDevice(ref: string): Promise<ChargeSession | null> {
  const device = await currentDeviceHash();
  if (!device) return null;
  const [row] = await db
    .select()
    .from(chargeSessions)
    .where(eq(chargeSessions.transactionRef, ref))
    .limit(1);
  // Someone else's session is indistinguishable from one that does not exist.
  if (!row || row.deviceTokenHash !== device) return null;
  return row;
}

/** This browser's recent sessions, newest first. */
export async function deviceSessions(limit = 20): Promise<ChargeSession[]> {
  const device = await currentDeviceHash();
  if (!device) return [];
  return db
    .select()
    .from(chargeSessions)
    .where(eq(chargeSessions.deviceTokenHash, device))
    .orderBy(desc(chargeSessions.startedAt))
    .limit(limit);
}

/** The name and phone this browser used last time, to prefill the start form. */
export async function lastDetails(): Promise<{ name: string; phone: string; plate: string } | null> {
  const [last] = await deviceSessions(1);
  if (!last) return null;
  return { name: last.customerName, phone: last.customerPhone, plate: last.plate ?? "" };
}

/** Move this browser's guest charges onto the account that just signed in here. */
export async function claimDeviceSessions(userId: number): Promise<void> {
  const device = await currentDeviceHash();
  if (!device) return;
  await db
    .update(chargeSessions)
    .set({ userId })
    .where(and(eq(chargeSessions.deviceTokenHash, device), isNull(chargeSessions.userId)));
}

/* ── Getting a charge back ────────────────────────────────────────────────
   The device cookie is the only thing tying a guest to their charge, and it
   is easy to lose: Safari's Private mode deletes it when the tab closes, and
   scanning the sticker again can open a different browser. The guest is then
   standing at their own charger with no way to see it or stop it, and after
   it ends, no way to see the bill.

   So a guest can claim a charge on this charger back with the phone number
   they started it with. It is deliberately narrow: only this charger, only
   the charge running now or one that finished recently, and a handful of
   wrong numbers locks the charger out for a while, so the form cannot be
   used to try numbers until one fits.
   ──────────────────────────────────────────────────────────────────────── */

/** How long after a charge ends its guest can still claim the bill back. */
const RECLAIM_WINDOW_MS = 6 * 3_600_000;
const MAX_WRONG = 5;
const LOCKOUT_MS = 15 * 60_000;
const wrongByCharger = new Map<string, { count: number; until: number }>();

/**
 * The charge on this charger a guest might want back: the one running, or
 * failing that the most recent unpaid one that ended within the window.
 */
export async function reclaimableOn(chargerId: string): Promise<ChargeSession | null> {
  const since = new Date(Date.now() - RECLAIM_WINDOW_MS);
  const [row] = await db
    .select()
    .from(chargeSessions)
    .where(
      and(
        eq(chargeSessions.chargerId, chargerId),
        // An account's charge comes back by signing in, never by a phone number.
        isNull(chargeSessions.userId),
        or(
          eq(chargeSessions.status, "active"),
          // A finished one only while it still owes: a paid bill has nothing
          // left for its guest to come back for.
          and(gte(chargeSessions.endedAt, since), eq(chargeSessions.paymentStatus, "unpaid")),
        ),
      ),
    )
    // Running first, then the most recent.
    .orderBy(desc(eq(chargeSessions.status, "active")), desc(chargeSessions.startedAt))
    .limit(1);
  // A claim placeholder has no platform session behind it yet.
  if (!row || row.transactionRef.startsWith("CLAIM-")) return null;
  return row;
}

export type ReclaimResult =
  | { ok: true; row: ChargeSession }
  | { ok: false; error: string };

/** Hand the charge on this charger to this browser, if the phone number matches. */
export async function reclaim(chargerId: string, rawPhone: string, deviceHash: string): Promise<ReclaimResult> {
  const now = Date.now();
  const lock = wrongByCharger.get(chargerId);
  if (lock && lock.until > now && lock.count >= MAX_WRONG) {
    return { ok: false, error: "Too many tries. Please wait 15 minutes, or ask the owner." };
  }

  const phone = normalisePhone(rawPhone);
  const row = await reclaimableOn(chargerId);
  if (!phone || !row || row.customerPhone !== phone) {
    const entry = lock && lock.until > now ? lock : { count: 0, until: now + LOCKOUT_MS };
    entry.count += 1;
    wrongByCharger.set(chargerId, entry);
    return {
      ok: false,
      error: row
        ? "That number does not match the charge on this charger."
        : "There is no recent charge on this charger to continue.",
    };
  }

  wrongByCharger.delete(chargerId);
  await db
    .update(chargeSessions)
    .set({ deviceTokenHash: deviceHash })
    .where(eq(chargeSessions.id, row.id));
  return { ok: true, row };
}

/** "wxy 1234", "WXY-1234" and "wxy1234" are one vehicle, so store one form. */
export const normalisePlate = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Malaysian mobile numbers in one form, digits only with the leading 0:
 * "+60 12-345 6789", "6012 3456789" and "012-3456789" all become 0123456789.
 * Returns null for anything that is not plausibly a phone number.
 */
export function normalisePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("60")) d = `0${d.slice(2)}`;
  if (!d.startsWith("0")) d = `0${d}`;
  return d.length >= 9 && d.length <= 12 ? d : null;
}
