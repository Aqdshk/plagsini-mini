import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { readLive } from "@/lib/charging";
import { isPlagsiniLive } from "@/lib/env";
import { LiveSessionView } from "@/components/live-session";

export default async function SessionPage({
  params,
}: {
  params: Promise<{ ref: string }>;
}) {
  const me = await requireStaff();
  const { ref } = await params;

  const [row] = await db
    .select()
    .from(chargeSessions)
    .where(eq(chargeSessions.transactionRef, ref))
    .limit(1);

  // Someone else's session is indistinguishable from one that does not exist.
  if (!row || row.staffId !== me.id) notFound();
  if (row.status !== "active") redirect("/history");

  const live = await readLive(row.transactionRef, row.startedAt, row.chargerId);

  return (
    <LiveSessionView
      demo={!isPlagsiniLive()}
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
