"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export type PaymentState = { error?: string; ok?: string } | null;

const STATUSES = ["unpaid", "paid", "waived"] as const;

/**
 * Set a session's payment status. Owner only.
 *
 * An amount can be entered too, for the case the app could not price: a
 * session closed with no measured energy has no amount until the owner says.
 */
export async function setPaymentAction(
  _prev: PaymentState,
  form: FormData,
): Promise<PaymentState> {
  await requireAdmin();
  const id = Number(form.get("id"));
  const status = String(form.get("status") ?? "");
  const amountRaw = String(form.get("amount") ?? "").trim();

  if (!Number.isFinite(id)) return { error: "Unknown session." };
  if (!STATUSES.includes(status as (typeof STATUSES)[number])) return { error: "Unknown status." };

  const patch: Partial<typeof chargeSessions.$inferInsert> = {
    paymentStatus: status,
    paidAt: status === "paid" ? new Date() : null,
  };
  if (amountRaw) {
    const amount = Number(amountRaw);
    if (!Number.isFinite(amount) || amount < 0) return { error: "Amount must be a number." };
    patch.amount = Math.round(amount * 100) / 100;
  }

  const updated = await db
    .update(chargeSessions)
    .set(patch)
    .where(eq(chargeSessions.id, id))
    .returning({ ref: chargeSessions.transactionRef });
  if (updated.length === 0) return { error: "Unknown session." };

  revalidatePath("/admin");
  revalidatePath(`/receipt/${updated[0].ref}`);
  return { ok: status === "paid" ? "Marked paid." : status === "waived" ? "Waived." : "Marked unpaid." };
}
