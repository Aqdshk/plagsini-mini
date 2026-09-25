import "server-only";
import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { authSessions, staff, type Staff } from "@/db/schema";

const scrypt = promisify(_scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const COOKIE = "hicom_session";

/**
 * How long a sign-in lasts, with and without "remember me".
 *
 * Thirty days is right for a personal phone at a workplace bay: nobody wants
 * to type a password while holding a cable. One day is for the other case,
 * which is real here, a borrowed or shared device, where a month-long session
 * hands the next person every colleague's charging history.
 */
const SESSION_DAYS = 30;
const SESSION_DAYS_SHORT = 1;

/* ── Passwords ─────────────────────────────────────────────────────────────
   scrypt from node:crypto rather than bcrypt or argon2. Both of those are
   native modules that need a compiler in the image, which turns a 200MB Alpine
   build into a multi-stage fight. scrypt is memory-hard, in the standard
   library, and needs no build step.
   ────────────────────────────────────────────────────────────────────────── */

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, keyHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;

  const key = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(keyHex, "hex");
  // Lengths must match before timingSafeEqual, which throws otherwise.
  if (key.length !== expected.length) return false;
  return timingSafeEqual(key, expected);
}

/* ── Sessions ─────────────────────────────────────────────────────────────
   The cookie holds a random token; only its SHA-256 is stored. Someone who can
   read the sessions table still cannot mint a working cookie from it.
   ────────────────────────────────────────────────────────────────────────── */

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(staffId: number, remember = true): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const days = remember ? SESSION_DAYS : SESSION_DAYS_SHORT;
  const expiresAt = new Date(Date.now() + days * 86_400_000);

  await db.insert(authSessions).values({
    staffId,
    tokenHash: hashToken(token),
    expiresAt,
  });

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Secure would break http://localhost during development.
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function getCurrentStaff(): Promise<Staff | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  const rows = await db
    .select({ staff })
    .from(authSessions)
    .innerJoin(staff, eq(authSessions.staffId, staff.id))
    .where(
      and(
        eq(authSessions.tokenHash, hashToken(token)),
        gt(authSessions.expiresAt, new Date()),
        eq(staff.active, true),
      ),
    )
    .limit(1);

  return rows[0]?.staff ?? null;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    await db.delete(authSessions).where(eq(authSessions.tokenHash, hashToken(token)));
  }
  jar.delete(COOKIE);
}

/* ── Guards ───────────────────────────────────────────────────────────────
   Called at the top of every protected page. Next.js `redirect` throws, so
   these never return null and callers can use the result directly.
   ────────────────────────────────────────────────────────────────────────── */

export async function requireStaff(): Promise<Staff> {
  const current = await getCurrentStaff();
  if (!current) redirect("/");
  return current;
}

export async function requireAdmin(): Promise<Staff> {
  const current = await getCurrentStaff();
  if (!current) redirect("/");
  // A signed-in non-admin is sent to their own screens rather than shown a
  // "forbidden" page that confirms the admin area exists at this address.
  if (current.role !== "admin") redirect("/chargers");
  return current;
}

/* ── Normalisation ────────────────────────────────────────────────────────── */

/** "wxy 1234", "WXY-1234" and "wxy1234" are one vehicle, so store one form. */
export const normalisePlate = (raw: string) =>
  raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const normaliseEmail = (raw: string) => raw.trim().toLowerCase();
