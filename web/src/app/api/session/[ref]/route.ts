import { NextResponse } from "next/server";
import { readLive } from "@/lib/charging";
import { chargePause } from "@/lib/chargers";
import { sessionForViewer } from "@/lib/history";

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
  const row = await sessionForViewer(ref);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (row.status !== "active") {
    return NextResponse.json({ status: row.status, live: null });
  }

  const [live, pause] = await Promise.all([
    readLive(row.transactionRef, row.startedAt, row.chargerId),
    chargePause(row.chargerId),
  ]);
  return NextResponse.json(
    { status: row.status, live, pause },
    { headers: { "Cache-Control": "no-store" } },
  );
}
