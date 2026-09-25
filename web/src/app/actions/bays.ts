"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { chargers } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { platformKnows } from "@/lib/chargers";

export type BayState = { error?: string; ok?: string } | null;

/**
 * The charge point id must match what the charger reports to the platform,
 * character for character. Get it wrong and the app looks fine but every start
 * fails, so it is normalised and validated here rather than trusted.
 */
function normaliseCpId(raw: string) {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export async function addBayAction(_prev: BayState, form: FormData): Promise<BayState> {
  await requireAdmin();

  const chargePointId = normaliseCpId(String(form.get("chargePointId") ?? ""));
  const name = String(form.get("name") ?? "").trim();
  const location = String(form.get("location") ?? "").trim() || null;
  const connectorType = String(form.get("connectorType") ?? "").trim() || null;
  const maxPowerRaw = String(form.get("maxPowerKw") ?? "").trim();
  const maxPowerKw = maxPowerRaw ? Number(maxPowerRaw) : null;

  if (!chargePointId) return { error: "Charge point ID is required." };
  if (!name) return { error: "Bay name is required." };
  if (maxPowerKw !== null && (!Number.isFinite(maxPowerKw) || maxPowerKw <= 0)) {
    return { error: "Max power must be a positive number." };
  }

  const [existing] = await db
    .select({ id: chargers.id })
    .from(chargers)
    .where(eq(chargers.chargePointId, chargePointId))
    .limit(1);
  if (existing) return { error: `${chargePointId} is already registered.` };

  // Check the id against the platform before accepting it. This is the real
  // guard: a mistyped id produces a bay that looks right, prints a QR code that
  // scans, and fails only at the moment someone is standing at the charger. The
  // form offers a picker where it can, but a picker is a convenience and this
  // is the thing that actually prevents the mistake.
  //
  // null means the platform could not be asked, not that the answer was no. A
  // timeout must not stop an administrator registering a bay.
  const known = await platformKnows(chargePointId);
  if (known === false) {
    return {
      error: `The platform does not list ${chargePointId} under this account. Check the ID with C Zero.`,
    };
  }

  // New bays go to the end of the list rather than jumping into the middle.
  const [{ highest }] = await db
    .select({ highest: sql<number>`coalesce(max(${chargers.sortOrder}), 0)` })
    .from(chargers);

  await db.insert(chargers).values({
    chargePointId,
    name,
    location,
    connectorType,
    maxPowerKw,
    sortOrder: Number(highest) + 1,
  });

  revalidatePath("/admin/bays");
  revalidatePath("/chargers");
  return { ok: `${name} added.` };
}

export async function toggleBayAction(_prev: BayState, form: FormData): Promise<BayState> {
  await requireAdmin();
  const id = Number(form.get("id"));
  if (!Number.isFinite(id)) return { error: "Unknown bay." };

  const [row] = await db.select().from(chargers).where(eq(chargers.id, id)).limit(1);
  if (!row) return { error: "Unknown bay." };

  // Retired rather than deleted: charge_sessions reference the charge point id,
  // and a deleted bay would leave old history pointing at nothing.
  await db.update(chargers).set({ active: !row.active }).where(eq(chargers.id, id));

  revalidatePath("/admin/bays");
  revalidatePath("/chargers");
  return { ok: `${row.name} ${row.active ? "retired" : "restored"}.` };
}
