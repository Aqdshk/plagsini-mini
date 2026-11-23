import { notFound, redirect } from "next/navigation";
import { readLive } from "@/lib/charging";
import { chargePause } from "@/lib/chargers";
import { sessionForViewer } from "@/lib/history";
import { isPlagsiniLive } from "@/lib/env";
import { LiveSessionView } from "@/components/live-session";

export default async function SessionPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const row = await sessionForViewer(decodeURIComponent(ref));
  if (!row) notFound();
  if (row.status !== "active") redirect(`/receipt/${encodeURIComponent(row.transactionRef)}`);

  const [live, pause] = await Promise.all([
    readLive(row.transactionRef, row.startedAt, row.chargerId),
    chargePause(row.chargerId),
  ]);

  return (
    <LiveSessionView
      demo={!isPlagsiniLive()}
      initialPause={pause}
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
