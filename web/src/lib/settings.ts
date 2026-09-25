import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings, type Settings } from "@/db/schema";

/**
 * The owner's settings row.
 *
 * Created on first read rather than by a seed step, so a fresh database works
 * without anyone remembering to run one.
 */
export async function getSettings(): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (row) return row;
  const [created] = await db
    .insert(settings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  // Another request created it between our read and our insert.
  const [again] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  return again;
}
