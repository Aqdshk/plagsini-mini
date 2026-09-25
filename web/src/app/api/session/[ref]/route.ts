import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { getCurrentStaff } from "@/lib/auth";
import { readLive } from "@/lib/charging";

/**
 * Telemetry poll for the live charging screen.
 *
 * The partner API key stays on this side of the wire: the browser asks us, we
 * ask PlagSini. Ownership is checked on every poll rather than trusted from the
 * page that opened it, so a guessed transaction ref reveals nothing.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ ref: string }> },
) {
  const me = await getCurrentStaff();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { ref } = await params;
  const [row] = await db
    .select()
    .from(chargeSessions)
    .where(eq(chargeSessions.transactionRef, ref))
    .limit(1);

  // Same 404 whether the session is missing or belongs to someone else.
  if (!row || row.staffId !== me.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (row.status !== "active") {
    return NextResponse.json({ status: row.status, live: null });
  }

  const live = await readLive(row.transactionRef, row.startedAt, row.chargerId);
  return NextResponse.json(
    { status: row.status, live },
    { headers: { "Cache-Control": "no-store" } },
  );
}
