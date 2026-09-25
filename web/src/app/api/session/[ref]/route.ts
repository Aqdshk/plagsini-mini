import { NextResponse } from "next/server";
import { readLive } from "@/lib/charging";
import { sessionForDevice } from "@/lib/guest";

/**
 * Telemetry poll for the live charging screen.
 *
 * The partner API key stays on this side of the wire: the browser asks us, we
 * ask PlagSini. Ownership is checked on every poll against the device cookie,
 * so a guessed transaction ref reveals nothing.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ ref: string }> },
) {
  const { ref } = await params;
  const row = await sessionForDevice(ref);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (row.status !== "active") {
    return NextResponse.json({ status: row.status, live: null });
  }

  const live = await readLive(row.transactionRef, row.startedAt, row.chargerId);
  return NextResponse.json(
    { status: row.status, live },
    { headers: { "Cache-Control": "no-store" } },
  );
}
