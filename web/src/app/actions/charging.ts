"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { beginCharge, endCharge } from "@/lib/charging";
import { ensureDeviceHash, normalisePhone, normalisePlate, reclaim, sessionForDevice } from "@/lib/guest";
import { PAYMENT_ENABLED } from "@/lib/payment";

export type ChargeState = { error?: string } | null;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/**
 * Start a charge as a guest.
 *
 * Name and phone are what let the owner chase an unpaid bill, so both are
 * required. The guest also has to tick that they will pay after charging: the
 * price is on screen, and the tick is what makes "I did not know" untrue.
 */
export async function startChargeAction(
  _prev: ChargeState,
  formData: FormData,
): Promise<ChargeState> {
  const chargerId = str(formData, "chargerId");
  const name = str(formData, "name").slice(0, 80);
  const phone = normalisePhone(str(formData, "phone"));
  const plateRaw = normalisePlate(str(formData, "plate"));
  const agreed = formData.get("agree") === "on";

  if (!name) return { error: "Please enter your name." };
  if (!phone) return { error: "Please enter a valid phone number." };
  if (PAYMENT_ENABLED && !agreed) return { error: "Please confirm you will pay after charging." };

  const deviceHash = await ensureDeviceHash();
  const result = await beginCharge({
    deviceHash,
    chargerId,
    name,
    phone,
    plate: plateRaw || null,
  });
  if (!result.ok) return { error: result.error };

  redirect(`/session/${encodeURIComponent(result.transactionRef)}`);
}

export async function stopChargeAction(
  _prev: ChargeState,
  formData: FormData,
): Promise<ChargeState> {
  const ref = str(formData, "transactionRef");
  const row = await sessionForDevice(ref);
  if (!row) return { error: "Session not found." };

  const result = await endCharge(row);
  if (!result.ok) return { error: result.error };

  redirect(`/receipt/${encodeURIComponent(ref)}`);
}

/**
 * "I have paid". Recorded as a claim for the owner to check against their
 * bank, never as payment: only the owner can mark a session paid.
 */
export async function claimPaidAction(
  _prev: ChargeState,
  formData: FormData,
): Promise<ChargeState> {
  const ref = str(formData, "transactionRef");
  const row = await sessionForDevice(ref);
  if (!row) return { error: "Session not found." };

  await db
    .update(chargeSessions)
    .set({ customerPaidClaimAt: new Date() })
    .where(and(eq(chargeSessions.id, row.id), isNull(chargeSessions.customerPaidClaimAt)));

  revalidatePath(`/receipt/${ref}`);
  revalidatePath("/admin");
  return null;
}

/**
 * Continue a charge this browser lost track of (closed Private tab, another
 * browser), by the phone number it was started with. See `reclaim`.
 */
export async function resumeChargeAction(
  _prev: ChargeState,
  formData: FormData,
): Promise<ChargeState> {
  const chargerId = str(formData, "chargerId");
  const phone = str(formData, "phone");
  if (!phone) return { error: "Enter the phone number you started with." };

  const result = await reclaim(chargerId, phone, await ensureDeviceHash());
  if (!result.ok) return { error: result.error };

  const ref = encodeURIComponent(result.row.transactionRef);
  redirect(result.row.status === "active" ? `/session/${ref}` : `/receipt/${ref}`);
}
