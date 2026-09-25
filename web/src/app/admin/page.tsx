import { and, desc, eq, gte, ne } from "drizzle-orm";
import { AdminNav } from "@/components/admin-nav";
import { db } from "@/db";
import { chargeSessions, chargers, staff } from "@/db/schema";
import { AdminReport } from "@/components/admin-report";
import { DemoBanner } from "@/components/demo-banner";
import { SITE_NAME } from "@/lib/site";
import { PageTitle } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { isPlagsiniLive } from "@/lib/env";
import type { AdminSession } from "@/lib/data";

export default async function AdminPage() {
  await requireAdmin();

  // Every finished session across the site for the longest range the report
  // shows (twelve months, plus the partial month it starts in), joined to the
  // staff record. The join is the whole point of this page: PlagSini knows the
  // kWh, only this database knows whose kWh it was.
  const now = new Date();
  const since = new Date(now.getTime() - 400 * 86_400_000);
  const rows = await db
    .select({
      transactionRef: chargeSessions.transactionRef,
      staffId: staff.id,
      staffName: staff.name,
      plate: staff.plate,
      chargerName: chargeSessions.chargerName,
      chargerId: chargeSessions.chargerId,
      startedAt: chargeSessions.startedAt,
      durationSec: chargeSessions.durationSec,
      energyKwh: chargeSessions.energyKwh,
      peakKw: chargeSessions.peakKw,
    })
    .from(chargeSessions)
    .innerJoin(staff, eq(chargeSessions.staffId, staff.id))
    .where(and(ne(chargeSessions.status, "active"), gte(chargeSessions.startedAt, since)))
    .orderBy(desc(chargeSessions.startedAt));

  // Utilisation is charging time over the time the bays could have been
  // charging, so it needs to know how many bays there are.
  const bayCount = (
    await db.select({ id: chargers.id }).from(chargers).where(eq(chargers.active, true))
  ).length;

  const sessions: AdminSession[] = rows.map((r) => ({
    transactionRef: r.transactionRef,
    staffId: r.staffId,
    staffName: r.staffName,
    plate: r.plate,
    chargerId: r.chargerId,
    chargerName: r.chargerName ?? r.chargerId,
    startedAt: r.startedAt.toISOString(),
    durationMin: (r.durationSec ?? 0) / 60,
    energyKwh: r.energyKwh ?? 0,
    peakKw: r.peakKw ?? 0,
  }));

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-5xl px-5 pb-20 pt-8">
      <PageTitle eyebrow={`${SITE_NAME} · All bays`} title="Charging report" />
      <AdminNav active="report" />
      {!isPlagsiniLive() ? <DemoBanner /> : null}

      <AdminReport sessions={sessions} bayCount={bayCount} now={now.toISOString()} />
    </main>
  );
}
