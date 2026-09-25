"use server";

import { revalidatePath } from "next/cache";
import { eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { authSessions, staff } from "@/db/schema";
import { hashPassword, normaliseEmail, normalisePlate, requireAdmin } from "@/lib/auth";

export type StaffState = { error?: string; ok?: string } | null;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/**
 * Administrators manage staff records here.
 *
 * Two rules run through all of it. Accounts are never deleted, only
 * deactivated, because charge_sessions reference them and a deleted person
 * takes their charging history with them. And an administrator cannot remove
 * their own access, so the site can never end up with nobody able to
 * administer it.
 */

export async function updateStaffAction(_prev: StaffState, form: FormData): Promise<StaffState> {
  const me = await requireAdmin();
  const id = Number(form.get("id"));
  if (!Number.isFinite(id)) return { error: "Unknown account." };

  const name = str(form, "name");
  const email = normaliseEmail(str(form, "email"));
  const plate = normalisePlate(str(form, "plate"));
  const phone = str(form, "phone");
  const role = str(form, "role") === "admin" ? "admin" : "staff";

  if (!name || !email || !plate || !phone) {
    return { error: "Name, plate, email and mobile are all required." };
  }
  if (!email.includes("@")) return { error: "That email address does not look right." };

  if (id === me.id && role !== "admin") {
    return { error: "You cannot remove your own administrator access." };
  }

  // Email and plate are unique. Check before writing so the failure is a
  // sentence rather than a database constraint error.
  const clash = await db
    .select({ id: staff.id, email: staff.email, plate: staff.plate })
    .from(staff)
    .where(ne(staff.id, id));
  if (clash.some((r) => r.email === email)) return { error: `${email} is already registered.` };
  if (clash.some((r) => r.plate === plate)) return { error: `${plate} is already registered.` };

  await db.update(staff).set({ name, email, plate, phone, role }).where(eq(staff.id, id));

  revalidatePath("/admin/staff");
  return { ok: `${name} updated.` };
}

export async function toggleStaffAction(_prev: StaffState, form: FormData): Promise<StaffState> {
  const me = await requireAdmin();
  const id = Number(form.get("id"));
  if (!Number.isFinite(id)) return { error: "Unknown account." };
  if (id === me.id) return { error: "You cannot deactivate your own account." };

  const [row] = await db.select().from(staff).where(eq(staff.id, id)).limit(1);
  if (!row) return { error: "Unknown account." };

  await db.update(staff).set({ active: !row.active }).where(eq(staff.id, id));

  // Deactivating has to end their sessions too, or the cookie they already
  // hold keeps working until it expires.
  if (row.active) {
    await db.delete(authSessions).where(eq(authSessions.staffId, id));
  }

  revalidatePath("/admin/staff");
  return { ok: `${row.name} ${row.active ? "deactivated" : "reactivated"}.` };
}

export async function resetPasswordAction(_prev: StaffState, form: FormData): Promise<StaffState> {
  await requireAdmin();
  const id = Number(form.get("id"));
  const password = String(form.get("password") ?? "");

  if (!Number.isFinite(id)) return { error: "Unknown account." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  const [row] = await db.select().from(staff).where(eq(staff.id, id)).limit(1);
  if (!row) return { error: "Unknown account." };

  await db
    .update(staff)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(staff.id, id));
  // Anyone signed in as them is signed out, including whoever they gave it to.
  await db.delete(authSessions).where(eq(authSessions.staffId, id));

  revalidatePath("/admin/staff");
  return { ok: `Password reset for ${row.name}. Tell them in person, not by email.` };
}

export async function createStaffAction(_prev: StaffState, form: FormData): Promise<StaffState> {
  await requireAdmin();

  const name = str(form, "name");
  const email = normaliseEmail(str(form, "email"));
  const plate = normalisePlate(str(form, "plate"));
  const phone = str(form, "phone");
  const password = String(form.get("password") ?? "");
  const role = str(form, "role") === "admin" ? "admin" : "staff";

  if (!name || !email || !plate || !phone) {
    return { error: "Name, plate, email and mobile are all required." };
  }
  if (!email.includes("@")) return { error: "That email address does not look right." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  const [dupeEmail] = await db.select({ id: staff.id }).from(staff).where(eq(staff.email, email)).limit(1);
  if (dupeEmail) return { error: `${email} is already registered.` };
  const [dupePlate] = await db.select({ id: staff.id }).from(staff).where(eq(staff.plate, plate)).limit(1);
  if (dupePlate) return { error: `${plate} is already registered.` };

  await db.insert(staff).values({
    name,
    email,
    plate,
    phone,
    role,
    passwordHash: await hashPassword(password),
  });

  revalidatePath("/admin/staff");
  return { ok: `${name} added.` };
}
