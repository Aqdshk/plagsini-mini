import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { userSessions, users, type User } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { normalisePhone, normalisePlate } from "@/lib/guest";

/**
 * Accounts for the people who charge.
 *
 * Kept apart from the admin logins in lib/auth.ts: a different table, a
 * different cookie, a different sign-in page. An admin is not a user and a
 * user is never an admin, so neither cookie can be mistaken for the other.
 */

const COOKIE = "mini_user";
const SESSION_DAYS = 90;

export const PASSWORD_MIN = 8;
export const PLATE_MAX = 12;

export const normaliseUsername = (raw: string) => raw.trim().toLowerCase();
export const validUsername = (u: string) => /^[a-z0-9._-]{3,30}$/.test(u);

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createUserSession(userId: number): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(userSessions).values({ userId, tokenHash: hashToken(token), expiresAt });

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ user: users })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(
      and(
        eq(userSessions.tokenHash, hashToken(token)),
        gt(userSessions.expiresAt, new Date()),
        eq(users.active, true),
      ),
    )
    .limit(1);
  return row?.user ?? null;
}

/** Signed-in user, or off to sign in and back here afterwards. */
export async function requireUser(next: string): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(safeNext(next))}`);
  return user;
}

export async function destroyUserSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(userSessions).where(eq(userSessions.tokenHash, hashToken(token)));
  jar.delete(COOKIE);
}

/** Sign out everywhere, as when a password is changed or reset. */
export async function endAllSessions(userId: number): Promise<void> {
  await db.delete(userSessions).where(eq(userSessions.userId, userId));
}

/** Where to go after signing in. Only paths inside this app. */
export function safeNext(raw: string | null | undefined): string {
  const next = String(raw ?? "");
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

/* A handful of wrong passwords locks the username for a while. In memory: one
   app instance, and a restart only forgives early. */
const MAX_WRONG = 5;
const LOCKOUT_MS = 15 * 60_000;
const wrongByName = new Map<string, { count: number; until: number }>();

export type SignIn = { ok: true; user: User } | { ok: false; error: string };

export async function checkCredentials(rawUsername: string, password: string): Promise<SignIn> {
  const username = normaliseUsername(rawUsername);
  const now = Date.now();
  const lock = wrongByName.get(username);
  if (lock && lock.until > now && lock.count >= MAX_WRONG) {
    return { ok: false, error: "Too many tries. Please wait 15 minutes and try again." };
  }

  const [row] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  const good = row && row.active && (await verifyPassword(password, row.passwordHash));
  if (!good) {
    const entry = lock && lock.until > now ? lock : { count: 0, until: now + LOCKOUT_MS };
    entry.count += 1;
    wrongByName.set(username, entry);
    return { ok: false, error: "Username or password is incorrect." };
  }
  wrongByName.delete(username);
  return { ok: true, user: row };
}

export type Profile = { username: string; phone: string; plate: string };

/** Clean and check the three profile fields. */
export function validateProfile(input: Profile): { ok: true; value: Profile } | { ok: false; error: string } {
  const username = normaliseUsername(input.username);
  const phone = normalisePhone(input.phone);
  const plate = normalisePlate(input.plate).slice(0, PLATE_MAX);
  if (!validUsername(username)) {
    return { ok: false, error: "Username needs 3 to 30 letters or numbers (. _ - are fine, no spaces)." };
  }
  if (!phone) return { ok: false, error: "Please enter a valid phone number." };
  if (plate.length < 2) return { ok: false, error: "Please enter your car plate number." };
  return { ok: true, value: { username, phone, plate } };
}

/** Create an account. Fails cleanly when the username is taken, including by a racing request. */
export async function createUser(
  input: Profile & { password: string },
): Promise<{ ok: true; user: User } | { ok: false; error: string }> {
  const checked = validateProfile(input);
  if (!checked.ok) return checked;
  if (input.password.length < PASSWORD_MIN) {
    return { ok: false, error: `Password needs at least ${PASSWORD_MIN} characters.` };
  }
  try {
    const [user] = await db
      .insert(users)
      .values({ ...checked.value, passwordHash: await hashPassword(input.password) })
      .returning();
    return { ok: true, user };
  } catch {
    return { ok: false, error: "That username is already taken." };
  }
}
