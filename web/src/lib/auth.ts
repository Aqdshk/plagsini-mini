import "server-only";
import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { admins, authSessions, type Admin } from "@/db/schema";

const scrypt = promisify(_scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const COOKIE = "mini_admin";

/** How long an owner stays signed in. */
const SESSION_DAYS = 30;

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

export async function createSession(adminId: number): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);

  await db.insert(authSessions).values({
    adminId,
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

export async function getCurrentAdmin(): Promise<Admin | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  const rows = await db
    .select({ admin: admins })
    .from(authSessions)
    .innerJoin(admins, eq(authSessions.adminId, admins.id))
    .where(
      and(
        eq(authSessions.tokenHash, hashToken(token)),
        gt(authSessions.expiresAt, new Date()),
        eq(admins.active, true),
      ),
    )
    .limit(1);

  return rows[0]?.admin ?? null;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    await db.delete(authSessions).where(eq(authSessions.tokenHash, hashToken(token)));
  }
  jar.delete(COOKIE);
}

/* ── Guard ────────────────────────────────────────────────────────────────
   Called at the top of every admin page. Next.js `redirect` throws, so this
   never returns null and callers can use the result directly.
   ────────────────────────────────────────────────────────────────────────── */

export async function requireAdmin(): Promise<Admin> {
  const current = await getCurrentAdmin();
  if (!current) redirect("/admin/login");
  return current;
}

export const normaliseEmail = (raw: string) => raw.trim().toLowerCase();
