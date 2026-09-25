import { NextResponse } from "next/server";
import { and, eq, gte, ne } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions, chargers, staff } from "@/db/schema";
import { getCurrentStaff } from "@/lib/auth";
import type { UsagePeriod } from "@/lib/analytics";
import { buildReport } from "@/lib/report-xlsx";

/**
 * The admin report as an .xlsx download.
 *
 * Takes the tab the admin is looking at (day, week or month) so the file
 * covers the same range as the screen. Answers 404 rather than 403 to anyone
 * who is not an admin, for the same reason the admin pages redirect: the
 * response should not confirm the export exists.
 */

const PERIODS: UsagePeriod[] = ["day", "week", "month"];

export async function GET(req: Request) {
  const me = await getCurrentStaff();
  if (!me || me.role !== "admin") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const asked = new URL(req.url).searchParams.get("period");
  const period: UsagePeriod = PERIODS.includes(asked as UsagePeriod) ? (asked as UsagePeriod) : "week";

  const now = new Date();
  const since = new Date(now.getTime() - 400 * 86_400_000);

  const [rows, bays] = await Promise.all([
    db
      .select({
        transactionRef: chargeSessions.transactionRef,
        staffId: staff.id,
        staffName: staff.name,
        plate: staff.plate,
        chargerId: chargeSessions.chargerId,
        chargerName: chargeSessions.chargerName,
        startedAt: chargeSessions.startedAt,
        endedAt: chargeSessions.endedAt,
        status: chargeSessions.status,
        durationSec: chargeSessions.durationSec,
        energyKwh: chargeSessions.energyKwh,
        peakKw: chargeSessions.peakKw,
      })
      .from(chargeSessions)
      .innerJoin(staff, eq(chargeSessions.staffId, staff.id))
      .where(and(ne(chargeSessions.status, "active"), gte(chargeSessions.startedAt, since))),
    db
      .select({ chargePointId: chargers.chargePointId, name: chargers.name })
      .from(chargers)
      .where(eq(chargers.active, true)),
  ]);

  const file = await buildReport({
    period,
    now,
    bays,
    sessions: rows.map((r) => ({
      ...r,
      chargerName: r.chargerName ?? r.chargerId,
      durationMin: (r.durationSec ?? 0) / 60,
      energyKwh: r.energyKwh ?? 0,
      peakKw: r.peakKw ?? 0,
    })),
  });

  const day = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
  const name = `HICOM-Charge-Report-${period}-${day}.xlsx`;

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
