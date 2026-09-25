"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export type SettingsState = { error?: string; ok?: string } | null;

/** A DuitNow QR screenshot is well under this; anything bigger is the wrong file. */
const MAX_QR_BYTES = 1_000_000;
const QR_TYPES = ["image/png", "image/jpeg", "image/webp"];

export async function saveSettingsAction(
  _prev: SettingsState,
  form: FormData,
): Promise<SettingsState> {
  await requireAdmin();
  await getSettings(); // make sure the row exists

  const text = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max) || null;
  const siteName = text("siteName", 80) ?? "Plagsini Mini";

  const patch: Partial<typeof settings.$inferInsert> = {
    siteName,
    payeeName: text("payeeName", 120),
    paymentNote: text("paymentNote", 500),
    contactPhone: text("contactPhone", 30),
    updatedAt: new Date(),
  };

  const file = form.get("duitnowQr");
  if (file instanceof File && file.size > 0) {
    if (!QR_TYPES.includes(file.type)) return { error: "QR must be a PNG, JPG or WEBP image." };
    if (file.size > MAX_QR_BYTES) return { error: "QR image must be under 1 MB." };
    const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    patch.duitnowQr = `data:${file.type};base64,${b64}`;
  }
  if (form.get("removeQr") === "on") patch.duitnowQr = null;

  await db.update(settings).set(patch).where(eq(settings.id, 1));

  revalidatePath("/", "layout");
  return { ok: "Saved." };
}
