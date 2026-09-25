import { desc } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { billRef } from "@/lib/money";

/**
 * Every session as CSV, for the owner's own records or accountant.
 * CSV rather than XLSX: it opens in Excel and Google Sheets alike and needs
 * no library.
 */
export async function GET() {
  if (!(await getCurrentAdmin())) return new Response("Not signed in", { status: 401 });

  const rows = await db.select().from(chargeSessions).orderBy(desc(chargeSessions.startedAt));

  // Quote everything and double inner quotes. A leading = + - @ is prefixed
  // with ' so a guest name cannot become a spreadsheet formula.
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };

  const header = [
    "reference", "started_at", "ended_at", "charger", "name", "phone", "plate",
    "status", "energy_kwh", "rate_per_kwh", "amount_rm", "payment_status", "paid_at", "duration_min",
  ];
  const lines = rows.map((r) =>
    [
      billRef(r.id),
      r.startedAt.toISOString(),
      r.endedAt?.toISOString(),
      r.chargerName ?? r.chargerId,
      r.customerName,
      r.customerPhone,
      r.plate,
      r.status,
      r.energyKwh?.toFixed(3),
      r.ratePerKwh.toFixed(2),
      r.amount?.toFixed(2),
      r.paymentStatus,
      r.paidAt?.toISOString(),
      r.durationSec === null ? null : Math.round(r.durationSec / 60),
    ]
      .map(cell)
      .join(","),
  );

  const date = new Date().toISOString().slice(0, 10);
  return new Response([header.join(","), ...lines].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="plagsini-mini-sessions-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
