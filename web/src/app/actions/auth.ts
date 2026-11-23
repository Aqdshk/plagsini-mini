"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { admins } from "@/db/schema";
import { createSession, destroySession, normaliseEmail, verifyPassword } from "@/lib/auth";

export type FormState = { error?: string } | null;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/**
 * Owner sign-in. Guests never see this: they charge without an account.
 * There is no self-registration. Admin accounts are made on the server with
 * scripts/create-admin.mjs.
 */
export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = normaliseEmail(str(formData, "email"));
  const password = str(formData, "password");
  if (!email || !password) return { error: "Enter your email or username, and password." };

  const [row] = await db.select().from(admins).where(eq(admins.email, email)).limit(1);

  // One message for both cases, so the form cannot be used to find accounts.
  const bad = { error: "Username or password is incorrect." };
  if (!row || !row.active) return bad;
  if (!(await verifyPassword(password, row.passwordHash))) return bad;

  await createSession(row.id);
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/admin/login");
}
