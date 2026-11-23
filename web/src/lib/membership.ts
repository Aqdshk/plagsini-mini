import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chargerMembers, chargers, users } from "@/db/schema";
import { listBays, type BayView } from "@/lib/chargers";
import { normaliseUsername } from "@/lib/users";

/**
 * Who may use which charger.
 *
 * A charger has at most one owner: whoever paired it first, or whoever an
 * admin assigns. The owner can share it with other accounts by username and
 * set its price. A charger with no owner is open to guests; an owned one takes
 * guests only if its owner switches that on.
 */

export type Role = "owner" | "member";
export type Outcome = { ok: true } | { ok: false; error: string };

export async function roleOn(chargerId: string, userId: number): Promise<Role | null> {
  const [row] = await db
    .select({ role: chargerMembers.role })
    .from(chargerMembers)
    .where(and(eq(chargerMembers.chargerId, chargerId), eq(chargerMembers.userId, userId)))
    .limit(1);
  return (row?.role as Role | undefined) ?? null;
}

export async function hasOwner(chargerId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: chargerMembers.id })
    .from(chargerMembers)
    .where(and(eq(chargerMembers.chargerId, chargerId), eq(chargerMembers.role, "owner")))
    .limit(1);
  return Boolean(row);
}

/** Whether someone outside the charger's members may charge on it. */
export async function guestAllowed(chargerId: string): Promise<boolean> {
  const [row] = await db
    .select({ on: chargers.guestCharging })
    .from(chargers)
    .where(eq(chargers.chargePointId, chargerId))
    .limit(1);
  if (!row) return false;
  return row.on || !(await hasOwner(chargerId));
}

export type MyCharger = BayView & { role: Role };

/** The user's chargers with live status, the ones they own first. */
export async function myChargers(userId: number): Promise<MyCharger[]> {
  const rows = await db
    .select({ chargerId: chargerMembers.chargerId, role: chargerMembers.role })
    .from(chargerMembers)
    .where(eq(chargerMembers.userId, userId));
  if (rows.length === 0) return [];
  const role = new Map(rows.map((r) => [r.chargerId, r.role as Role]));
  return (await listBays())
    .filter((b) => role.has(b.id))
    .map((b) => ({ ...b, role: role.get(b.id)! }))
    .sort((a, b) => (a.role === b.role ? 0 : a.role === "owner" ? -1 : 1));
}

/** The unique index on owners settles two people pairing at the same moment. */
export async function pairAsOwner(chargerId: string, userId: number): Promise<boolean> {
  if (await roleOn(chargerId, userId)) return true;
  try {
    await db.insert(chargerMembers).values({ chargerId, userId, role: "owner" });
    return true;
  } catch {
    return false;
  }
}

export type Member = { userId: number; username: string; phone: string; plate: string; role: Role };

export async function membersOf(chargerId: string): Promise<Member[]> {
  const rows = await db
    .select({
      userId: users.id,
      username: users.username,
      phone: users.phone,
      plate: users.plate,
      role: chargerMembers.role,
    })
    .from(chargerMembers)
    .innerJoin(users, eq(chargerMembers.userId, users.id))
    .where(eq(chargerMembers.chargerId, chargerId))
    .orderBy(asc(chargerMembers.createdAt));
  return rows.map((m) => ({ ...m, role: m.role as Role }));
}

/** The owner shares the charger with an existing account. */
export async function shareWith(chargerId: string, ownerId: number, rawUsername: string): Promise<Outcome> {
  if ((await roleOn(chargerId, ownerId)) !== "owner") return { ok: false, error: "Only the owner can share." };
  const username = normaliseUsername(rawUsername);
  const [target] = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
  if (!target) return { ok: false, error: "No account with that username." };
  if (await roleOn(chargerId, target.id)) return { ok: false, error: "That person already uses this charger." };
  await db.insert(chargerMembers).values({ chargerId, userId: target.id, role: "member" });
  return { ok: true };
}

/** Unpair a charger entirely. */
export async function release(chargerId: string): Promise<void> {
  await db.delete(chargerMembers).where(eq(chargerMembers.chargerId, chargerId));
  // A charger with no owner is open anyway; the next owner starts private.
  await db.update(chargers).set({ guestCharging: false }).where(eq(chargers.chargePointId, chargerId));
}

/** The owner removes someone, or a member leaves. The owner leaving releases the charger. */
export async function removeMember(chargerId: string, actorId: number, targetUserId: number): Promise<Outcome> {
  const actor = await roleOn(chargerId, actorId);
  if (!actor) return { ok: false, error: "You do not use this charger." };
  if (actorId !== targetUserId && actor !== "owner") return { ok: false, error: "Only the owner can remove people." };
  if ((await roleOn(chargerId, targetUserId)) === "owner") {
    await release(chargerId);
    return { ok: true };
  }
  await db
    .delete(chargerMembers)
    .where(and(eq(chargerMembers.chargerId, chargerId), eq(chargerMembers.userId, targetUserId)));
  return { ok: true };
}

/** Owner username and member count per charger, for the admin screens. */
export async function ownersOf(chargerIds: string[]): Promise<Map<string, { owner: string | null; members: number }>> {
  const out = new Map<string, { owner: string | null; members: number }>();
  if (chargerIds.length === 0) return out;
  const rows = await db
    .select({ chargerId: chargerMembers.chargerId, role: chargerMembers.role, username: users.username })
    .from(chargerMembers)
    .innerJoin(users, eq(chargerMembers.userId, users.id))
    .where(inArray(chargerMembers.chargerId, chargerIds));
  for (const r of rows) {
    const e = out.get(r.chargerId) ?? { owner: null, members: 0 };
    if (r.role === "owner") e.owner = r.username;
    else e.members += 1;
    out.set(r.chargerId, e);
  }
  return out;
}
