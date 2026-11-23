"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions, chargerMembers, chargers, users } from "@/db/schema";
import { hashPassword, requireAdmin } from "@/lib/auth";
import { PASSWORD_MIN, createUser, endAllSessions, normaliseUsername, validateProfile } from "@/lib/users";
import { hasOwner, release, roleOn } from "@/lib/membership";
import { getBay } from "@/lib/chargers";

/**
 * Admin management of accounts and of who is paired to which charger. Every
 * action checks the admin session itself: a server action is a public
 * endpoint, whatever page it was rendered on.
 */

export type AdminFormState = { error?: string; ok?: string } | null;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const idOf = (fd: FormData) => Number(str(fd, "userId"));
const chargerPath = (id: string) => `/admin/bays/${encodeURIComponent(id)}`;

function refresh(userId: number | null, chargerId: string | null) {
  if (userId !== null) revalidatePath(`/admin/users/${userId}`);
  if (chargerId) revalidatePath(chargerPath(chargerId));
  revalidatePath("/admin/users");
  revalidatePath("/admin/bays");
}

export async function adminCreateUserAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const created = await createUser({
    username: str(fd, "username"),
    phone: str(fd, "phone"),
    plate: str(fd, "plate"),
    password: String(fd.get("password") ?? ""),
  });
  if (!created.ok) return { error: created.error };
  redirect(`/admin/users/${created.user.id}`);
}

export async function adminUpdateUserAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const id = idOf(fd);
  const checked = validateProfile({ username: str(fd, "username"), phone: str(fd, "phone"), plate: str(fd, "plate") });
  if (!checked.ok) return { error: checked.error };
  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, checked.value.username), ne(users.id, id)))
    .limit(1);
  if (taken) return { error: "Another account already uses that username." };
  await db.update(users).set(checked.value).where(eq(users.id, id));
  refresh(id, null);
  return { ok: "Saved." };
}

export async function adminSetPasswordAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const id = idOf(fd);
  const password = String(fd.get("password") ?? "");
  if (password.length < PASSWORD_MIN) return { error: `At least ${PASSWORD_MIN} characters.` };
  await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, id));
  await endAllSessions(id);
  return { ok: "Password set. The user is signed out everywhere." };
}

export async function adminToggleUserAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = idOf(fd);
  const active = str(fd, "active") === "true";
  await db.update(users).set({ active }).where(eq(users.id, id));
  if (!active) await endAllSessions(id);
  refresh(id, null);
}

/**
 * Delete an account. Its pairings and logins go with it; its charges stay in
 * the records under the name they were made with. A charger it owned becomes
 * unowned, for everyone who shared it.
 */
export async function adminDeleteUserAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = idOf(fd);
  const owned = await db
    .select({ chargerId: chargerMembers.chargerId })
    .from(chargerMembers)
    .where(and(eq(chargerMembers.userId, id), eq(chargerMembers.role, "owner")));
  for (const o of owned) await release(o.chargerId);
  await db.delete(users).where(eq(users.id, id));
  revalidatePath("/admin/bays");
  redirect("/admin/users");
}

/** Pair a charger to a user: as owner if it has none, otherwise as a shared user. */
export async function adminPairAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const id = idOf(fd);
  const bay = await getBay(str(fd, "chargerId"));
  if (!bay) return { error: "Choose a charger." };
  if (await roleOn(bay.id, id)) return { error: "Already paired to this user." };
  const role = (await hasOwner(bay.id)) ? "member" : "owner";
  try {
    await db.insert(chargerMembers).values({ chargerId: bay.id, userId: id, role });
  } catch {
    return { error: "Could not pair. Reload and try again." };
  }
  refresh(id, bay.id);
  return { ok: role === "owner" ? "Paired as owner." : "Shared (the charger already has an owner)." };
}

/** Remove one user from a charger. Removing the owner unpairs it for everyone. */
export async function adminUnpairAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = idOf(fd);
  const chargerId = str(fd, "chargerId");
  if ((await roleOn(chargerId, id)) === "owner") await release(chargerId);
  else await db.delete(chargerMembers).where(and(eq(chargerMembers.chargerId, chargerId), eq(chargerMembers.userId, id)));
  refresh(id, chargerId);
}

/** Make this username the owner. A previous owner stays on as a shared user. */
export async function adminSetOwnerAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const chargerId = str(fd, "chargerId");
  const [row] = await db.select({ id: chargers.id }).from(chargers).where(eq(chargers.chargePointId, chargerId)).limit(1);
  if (!row) return { error: "Unknown charger." };
  const username = normaliseUsername(str(fd, "username"));
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
  if (!user) return { error: "No account with that username. Create it under Users first." };

  await db.transaction(async (tx) => {
    await tx
      .update(chargerMembers)
      .set({ role: "member" })
      .where(and(eq(chargerMembers.chargerId, chargerId), eq(chargerMembers.role, "owner")));
    await tx
      .insert(chargerMembers)
      .values({ chargerId, userId: user.id, role: "owner" })
      .onConflictDoUpdate({
        target: [chargerMembers.chargerId, chargerMembers.userId],
        set: { role: "owner" },
      });
  });
  refresh(user.id, chargerId);
  return { ok: `${username} now owns this charger.` };
}

export async function adminReleaseChargerAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const chargerId = str(fd, "chargerId");
  await release(chargerId);
  refresh(null, chargerId);
}

export async function adminGuestChargingAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const chargerId = str(fd, "chargerId");
  await db.update(chargers).set({ guestCharging: str(fd, "on") === "true" }).where(eq(chargers.chargePointId, chargerId));
  refresh(null, chargerId);
}

/**
 * Delete a charger, only if it has never been used. One with charges behind it
 * is retired instead, so old receipts and reports still name it.
 */
export async function adminDeleteChargerAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const chargerId = str(fd, "chargerId");
  const [used] = await db
    .select({ id: chargeSessions.id })
    .from(chargeSessions)
    .where(eq(chargeSessions.chargerId, chargerId))
    .limit(1);
  if (used) return { error: "This charger has charging history, so it cannot be deleted. Retire it instead." };
  await db.delete(chargerMembers).where(eq(chargerMembers.chargerId, chargerId));
  await db.delete(chargers).where(eq(chargers.chargePointId, chargerId));
  revalidatePath("/admin/bays");
  revalidatePath("/");
  redirect("/admin/bays");
}
