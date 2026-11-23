import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chargerMembers } from "@/db/schema";

/** The charger ids that have an owner, for hiding private ones from the public list. */
export async function hasOwnerMap(): Promise<Set<string>> {
  const rows = await db
    .select({ id: chargerMembers.chargerId })
    .from(chargerMembers)
    .where(eq(chargerMembers.role, "owner"));
  return new Set(rows.map((r) => r.id));
}
