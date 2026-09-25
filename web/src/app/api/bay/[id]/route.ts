import { NextResponse } from "next/server";
import { canStart, getBay } from "@/lib/chargers";

/**
 * Live status of one bay, for the bay page and the QR landing page.
 *
 * Polled while someone is standing at the charger, so the start button
 * unlocks the moment the cable goes in instead of after a manual refresh.
 *
 * Public on purpose: the QR landing page is reached before signing in, and
 * whether a registered bay is free or has a cable in it says nothing about
 * anyone. It answers only for bays registered here; an unknown id is a 404,
 * so this cannot be used to probe other chargers on the platform.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bay = await getBay(id);
  if (!bay) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(
    { status: bay.status, startable: canStart(bay.status) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
