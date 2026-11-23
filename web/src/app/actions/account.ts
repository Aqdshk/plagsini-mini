"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { chargers, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  PASSWORD_MIN,
  checkCredentials,
  createUser,
  createUserSession,
  destroyUserSession,
  endAllSessions,
  getCurrentUser,
  safeNext,
  validateProfile,
} from "@/lib/users";
import { hasOwner, pairAsOwner, removeMember, roleOn, shareWith } from "@/lib/membership";
import { getBay } from "@/lib/chargers";
import { claimDeviceSessions } from "@/lib/guest";
import { parseRate } from "@/lib/money";

export type FormState = { error?: string; ok?: string } | null;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const chargerIdOf = (fd: FormData) => str(fd, "chargerId").toUpperCase();

/**
 * Someone who tapped "Pair this charger" before they had an account has
 * already said yes, so it is paired once they are signed in. Only an unowned
 * charger: an owned one is joined when its owner shares it, never by its QR.
 */
async function pairAfterSignIn(userId: number, rawChargerId: string): Promise<string | null> {
  if (!rawChargerId) return null;
  const bay = await getBay(rawChargerId);
  if (!bay) return null;
  if (!(await roleOn(bay.id, userId)) && !(await hasOwner(bay.id))) await pairAsOwner(bay.id, userId);
  return `/c/${encodeURIComponent(bay.id)}`;
}

export async function registerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const password = String(fd.get("password") ?? "");
  if (password !== String(fd.get("confirm") ?? "")) return { error: "The two passwords do not match." };

  const created = await createUser({
    username: str(fd, "username"),
    phone: str(fd, "phone"),
    plate: str(fd, "plate"),
    password,
  });
  if (!created.ok) return { error: created.error };

  await claimDeviceSessions(created.user.id);
  await createUserSession(created.user.id);
  redirect((await pairAfterSignIn(created.user.id, str(fd, "pair"))) ?? safeNext(str(fd, "next")));
}

export async function userLoginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const username = str(fd, "username");
  const password = String(fd.get("password") ?? "");
  if (!username || !password) return { error: "Enter your username and password." };

  const result = await checkCredentials(username, password);
  if (!result.ok) return { error: result.error };

  await claimDeviceSessions(result.user.id);
  await createUserSession(result.user.id);
  redirect((await pairAfterSignIn(result.user.id, str(fd, "pair"))) ?? safeNext(str(fd, "next")));
}

export async function userLogoutAction(): Promise<void> {
  await destroyUserSession();
  redirect("/");
}

export async function pairChargerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const chargerId = chargerIdOf(fd);
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/c/${chargerId}`)}`);

  const bay = await getBay(chargerId);
  if (!bay) return { error: "Unknown charger." };
  if (!(await roleOn(bay.id, user.id))) {
    if (await hasOwner(bay.id)) return { error: "This charger is already paired to another account." };
    if (!(await pairAsOwner(bay.id, user.id))) return { error: "This charger was just paired to another account." };
  }
  redirect(`/c/${encodeURIComponent(bay.id)}`);
}

export async function updateProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const checked = validateProfile({ username: str(fd, "username"), phone: str(fd, "phone"), plate: str(fd, "plate") });
  if (!checked.ok) return { error: checked.error };

  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, checked.value.username), ne(users.id, user.id)))
    .limit(1);
  if (taken) return { error: "That username is already taken." };

  await db.update(users).set(checked.value).where(eq(users.id, user.id));
  revalidatePath("/account");
  return { ok: "Saved." };
}

export async function changePasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (!(await verifyPassword(current, user.passwordHash))) return { error: "Your current password is not right." };
  if (next.length < PASSWORD_MIN) return { error: `Your new password needs at least ${PASSWORD_MIN} characters.` };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "The two new passwords do not match." };

  await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, user.id));
  // Every other phone signed in to this account is signed out; this one stays.
  await endAllSessions(user.id);
  await createUserSession(user.id);
  return { ok: "Password changed." };
}

/** The owner's price per kWh. Shown as an estimate; it applies to new charges only. */
export async function setRateAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const chargerId = chargerIdOf(fd);
  if ((await roleOn(chargerId, user.id)) !== "owner") return { error: "Only the owner can set the price." };
  const ratePerKwh = parseRate(fd.get("ratePerKwh"));
  if (ratePerKwh === null) return { error: "Price must be a number, for example 0.60." };
  await db.update(chargers).set({ ratePerKwh }).where(eq(chargers.chargePointId, chargerId));
  revalidatePath("/account");
  revalidatePath("/");
  return { ok: "Price saved. It applies to your next charge." };
}

export async function guestChargingAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const chargerId = chargerIdOf(fd);
  if ((await roleOn(chargerId, user.id)) !== "owner") return;
  await db
    .update(chargers)
    .set({ guestCharging: str(fd, "on") === "true" })
    .where(eq(chargers.chargePointId, chargerId));
  revalidatePath("/account");
}

export async function shareAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const result = await shareWith(chargerIdOf(fd), user.id, str(fd, "username"));
  if (!result.ok) return { error: result.error };
  revalidatePath("/account");
  return { ok: "Shared." };
}

export async function removeMemberAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  await removeMember(chargerIdOf(fd), user.id, Number(str(fd, "userId")));
  revalidatePath("/account");
  revalidatePath("/");
}
