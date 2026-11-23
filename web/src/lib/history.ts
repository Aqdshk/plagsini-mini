import "server-only";
import { and, desc, eq, inArray, ne, not, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { chargerMembers, chargeSessions, type ChargeSession } from "@/db/schema";
import { roleOn } from "@/lib/membership";
import { sessionForDevice } from "@/lib/guest";
import { getCurrentUser } from "@/lib/users";

/**
 * Who may see a charge: the browser that started it, the account that started
 * it, or anyone paired to that charger. Someone else's session is
 * indistinguishable from one that does not exist.
 */
export async function sessionForViewer(ref: string): Promise<ChargeSession | null> {
  const mine = await sessionForDevice(ref);
  if (mine) return mine;
  const user = await getCurrentUser();
  if (!user) return null;
  const [row] = await db.select().from(chargeSessions).where(eq(chargeSessions.transactionRef, ref)).limit(1);
  if (!row) return null;
  if (row.userId === user.id) return row;
  return (await roleOn(row.chargerId, user.id)) ? row : null;
}

/** The charge running on a charger now, if any. A start still being set up does not count. */
export async function activeOn(chargerId: string): Promise<ChargeSession | null> {
  const [row] = await db
    .select()
    .from(chargeSessions)
    .where(and(eq(chargeSessions.chargerId, chargerId), eq(chargeSessions.status, "active")))
    .limit(1);
  return row && !row.transactionRef.startsWith("CLAIM-") ? row : null;
}

/** A charge running on any charger paired to this user. */
export async function activeForUser(userId: number): Promise<ChargeSession | null> {
  const ids = (
    await db.select({ id: chargerMembers.chargerId }).from(chargerMembers).where(eq(chargerMembers.userId, userId))
  ).map((r) => r.id);
  if (ids.length === 0) return null;
  const [row] = await db
    .select()
    .from(chargeSessions)
    .where(
      and(
        inArray(chargeSessions.chargerId, ids),
        eq(chargeSessions.status, "active"),
        not(like(chargeSessions.transactionRef, "CLAIM-%")),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function userTotals(userId: number) {
  const [row] = await db
    .select({
      charges: sql<number>`count(*)::int`,
      energyKwh: sql<number>`coalesce(sum(${chargeSessions.energyKwh}), 0)::float8`,
      durationSec: sql<number>`coalesce(sum(${chargeSessions.durationSec}), 0)::int`,
      amount: sql<number>`coalesce(sum(${chargeSessions.amount}), 0)::float8`,
    })
    .from(chargeSessions)
    .where(and(eq(chargeSessions.userId, userId), ne(chargeSessions.status, "active")));
  return row;
}

export async function userSessionList(userId: number, limit = 50): Promise<ChargeSession[]> {
  return db
    .select()
    .from(chargeSessions)
    .where(eq(chargeSessions.userId, userId))
    .orderBy(desc(chargeSessions.startedAt))
    .limit(limit);
}
