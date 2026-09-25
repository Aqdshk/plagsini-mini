import { notFound, redirect } from "next/navigation";
import { readLive } from "@/lib/charging";
import { sessionForDevice } from "@/lib/guest";
import { isPlagsiniLive } from "@/lib/env";
import { LiveSessionView } from "@/components/live-session";

export default async function SessionPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const row = await sessionForDevice(decodeURIComponent(ref));
  if (!row) notFound();
  if (row.status !== "active") redirect(`/receipt/${encodeURIComponent(row.transactionRef)}`);

  const live = await readLive(row.transactionRef, row.startedAt, row.chargerId);

  return (
    <LiveSessionView
      demo={!isPlagsiniLive()}
      ratePerKwh={row.ratePerKwh}
      initial={
        live ?? {
          transactionRef: row.transactionRef,
          chargerId: row.chargerId,
          chargerName: row.chargerName ?? row.chargerId,
          startedAt: row.startedAt.toISOString(),
          soc: null,
          powerKw: 0,
          currentA: 0,
          voltageV: 0,
          energyKwh: 0,
          readingAt: null,
        }
      }
    />
  );
}
