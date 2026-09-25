"use server";

import { redirect } from "next/navigation";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { staff } from "@/db/schema";
import {
  createSession,
  destroySession,
  hashPassword,
  normaliseEmail,
  normalisePlate,
  verifyPassword,
} from "@/lib/auth";

export type FormState = { error?: string } | null;

/**
 * Where to send someone after they sign in.
 *
 * Only same-site paths are honoured. An unchecked `next` is an open redirect:
 * a link to our login page could bounce a signed-in member of staff to any
 * site, which is exactly how a convincing credential-phishing page gets built.
 * A leading "//" is rejected too, since the browser reads it as a host.
 */
function safeNext(form: FormData): string | null {
  const raw = String(form.get("next") ?? "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export async function registerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const name = str(formData, "name");
  const plate = normalisePlate(str(formData, "plate"));
  const email = normaliseEmail(str(formData, "email"));
  const phone = str(formData, "phone");
  const password = str(formData, "password");

  if (!name || !plate || !email || !phone || !password) {
    return { error: "Please fill in every field." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }
  if (!email.includes("@")) {
    return { error: "That email address does not look right." };
  }

  const clash = await db
    .select({ email: staff.email, plate: staff.plate })
    .from(staff)
    .where(or(eq(staff.email, email), eq(staff.plate, plate)))
    .limit(1);

  if (clash.length > 0) {
    // Say which one collided: both are things the person can check themselves,
    // and neither reveals anything they could not already test by trying.
    return {
      error:
        clash[0].email === email
          ? "That email is already registered."
          : "That plate number is already registered.",
    };
  }

  const [created] = await db
    .insert(staff)
    .values({ name, plate, email, phone, passwordHash: await hashPassword(password) })
    .returning({ id: staff.id });

  await createSession(created.id);
  redirect(safeNext(formData) ?? "/chargers");
}

export async function loginAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = normaliseEmail(str(formData, "email"));
  const password = str(formData, "password");

  if (!email || !password) return { error: "Enter your email and password." };

  const [row] = await db.select().from(staff).where(eq(staff.email, email)).limit(1);

  // One message for both "no such account" and "wrong password", so the form
  // cannot be used to find out which addresses are registered.
  const bad = { error: "Email or password is incorrect." };
  if (!row || !row.active) return bad;
  if (!(await verifyPassword(password, row.passwordHash))) return bad;

  await createSession(row.id);
  redirect(safeNext(formData) ?? "/chargers");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/");
}
