"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { beginCharge, endCharge } from "@/lib/charging";
import { getCurrentStaff, requireStaff } from "@/lib/auth";

export type ChargeState = { error?: string } | null;

/**
 * Start a charge.
 *
 * Signing in is deliberately not required to reach this point. Someone standing
 * at a bay scans the code and presses start; only then are they asked who they
 * are, and the app returns them to the same bay and starts the charge. Asking
 * for a password before they have seen what they are signing into is how a
 * one-time visitor gives up and walks away.
 */
export async function startChargeAction(
  _prev: ChargeState,
  formData: FormData,
): Promise<ChargeState> {
  const chargerId = String(formData.get("chargerId") ?? "");
  const me = await getCurrentStaff();

  if (!me) {
    // Carry both the bay and the intent, so the charge begins on return
    // rather than making them press start a second time.
    const next = encodeURIComponent(`/c/${chargerId}?start=1`);
    redirect(`/?next=${next}`);
  }

  const result = await beginCharge(me.id, chargerId);
  if (!result.ok) return { error: result.error };

  revalidatePath("/chargers");
  redirect(`/session/${result.transactionRef}`);
}

export async function stopChargeAction(
  _prev: ChargeState,
  formData: FormData,
): Promise<ChargeState> {
  const me = await requireStaff();
  const ref = String(formData.get("transactionRef") ?? "");

  const result = await endCharge(me.id, ref);
  if (!result.ok) return { error: result.error };

  revalidatePath("/chargers");
  revalidatePath("/history");
  redirect("/history");
}
