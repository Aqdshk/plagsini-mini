import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { desc, eq } from "drizzle-orm";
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
