import Link from "next/link";
import { and, desc, eq, gte, ne } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions, chargers } from "@/db/schema";
import { BottomNav, Card, PageTitle } from "@/components/ui";
import { IdlePlug } from "@/components/art";
import {
  BoltIcon,
  CalendarIcon,
  ChargerIcon,
  ChevronRightIcon,
  ClockIcon,
} from "@/components/icons";
import { requireStaff } from "@/lib/auth";
import { UsagePanel } from "@/components/usage-panel";
import type { UsagePoint } from "@/lib/analytics";

/**
 * The day a charge happened, in Malaysian time.
 *
 * toISOString is UTC, so a charge at seven in the morning was listed under the
 * previous day: the one thing on the row somebody checks against their own
 * memory, wrong by a date.
 */
function mytDate(d: Date): string {
  return new Date(d.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * What each session status looks like in the list.
 *
 * Colours are set outright rather than through the ink tokens: these pills sit
 * on frosted white, and their meaning has to survive whatever ground a future
 * layout puts them on.
 */
const STATUS: Record<string, { label: string; pill: string; dot: string }> = {
  completed: { label: "Completed", pill: "bg-[#e3f8ee] text-[#0e8a5f]", dot: "bg-[#18c98a]" },
  active: { label: "Charging", pill: "bg-[#e1f0fd] text-[#1f6c9f]", dot: "bg-[#3b9be0]" },
  // Auto-closed after twelve hours with no measured energy. "Not stopped" is
  // what happened from the driver's side; "expired" is the database's word.
  expired: { label: "Not stopped", pill: "bg-[#fbf1d9] text-[#956400]", dot: "bg-[#e0a526]" },
  failed: { label: "Failed", pill: "bg-[#fdebec] text-[#9f2f2d]", dot: "bg-[#d9534f]" },
};

export default async function HistoryPage() {
  const me = await requireStaff();

  // Joined to the bay, so each row can say which connector and what power it
  // ran on. A left join: a bay retired and renamed since still has history.
  const rows = await db
    .select({
      id: chargeSessions.id,
      transactionRef: chargeSessions.transactionRef,
      chargerId: chargeSessions.chargerId,
      chargerName: chargeSessions.chargerName,
      startedAt: chargeSessions.startedAt,
      status: chargeSessions.status,
      durationSec: chargeSessions.durationSec,
      energyKwh: chargeSessions.energyKwh,
      connectorType: chargers.connectorType,
      maxPowerKw: chargers.maxPowerKw,
    })
    .from(chargeSessions)
    .leftJoin(chargers, eq(chargers.chargePointId, chargeSessions.chargerId))
    .where(eq(chargeSessions.staffId, me.id))
    .orderBy(desc(chargeSessions.startedAt))
    .limit(50);

  // A year and a bit of finished sessions for the usage chart: twelve months
  // back plus the partial month at the start. Only the three numbers the chart
  // needs, so this stays small however much someone charges.
  const now = new Date();
  const since = new Date(now.getTime() - 400 * 86_400_000);
  const usageRows = await db
    .select({
      startedAt: chargeSessions.startedAt,
      energyKwh: chargeSessions.energyKwh,
      durationSec: chargeSessions.durationSec,
    })
    .from(chargeSessions)
    .where(
      and(
        eq(chargeSessions.staffId, me.id),
        ne(chargeSessions.status, "active"),
        gte(chargeSessions.startedAt, since),
      ),
    );
  const usage: UsagePoint[] = usageRows.map((r) => ({
    startedAt: r.startedAt.toISOString(),
    energyKwh: r.energyKwh ?? 0,
    durationMin: (r.durationSec ?? 0) / 60,
  }));

  // The strip totals what the chart above covers, which is the last twelve
  // months. They used to be totalled from the fifty rows in the list below,
  // so a heavy user's "Sessions" quietly stopped counting at fifty.
  //
  // "expired" sessions were auto-closed with no measured energy, so they are
  // counted as sessions but contribute nothing to the kWh total.
  const totalKwh = usage.reduce((n, r) => n + r.energyKwh, 0);
  const totalMin = usage.reduce((n, r) => n + r.durationMin, 0);

  const stats = [
    { label: "Sessions", value: String(usage.length), unit: "", Icon: ChargerIcon },
    { label: "Energy", value: totalKwh.toFixed(0), unit: "kWh", Icon: BoltIcon },
    { label: "Time", value: (totalMin / 60).toFixed(0), unit: "h", Icon: ClockIcon },
  ];

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] pt-8">
      <PageTitle back={{ href: "/chargers", label: "Charge" }} title="History" />

      <div
        className="surface rise mt-6 grid grid-cols-3 divide-x divide-[var(--color-line)] overflow-hidden rounded-[20px] border border-white/70 bg-white/[0.93] shadow-[0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-md"
        style={{ "--index": 1 } as React.CSSProperties}
      >
        {stats.map(({ label, value, unit, Icon }) => (
          <div key={label} className="flex items-start gap-2.5 px-3.5 py-4">
            <Icon size={20} className="mt-0.5 shrink-0 text-[#0f2b3c]" />
            <div className="min-w-0">
              <div className="text-[0.5625rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
                {label}
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="tnum text-[1.375rem] font-bold leading-none text-[var(--color-ink)]">
                  {value}
                </span>
                {unit ? (
                  <span className="text-[0.6875rem] font-medium text-[var(--color-ink-muted)]">{unit}</span>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </div>

      <UsagePanel points={usage} now={now.toISOString()} />

      {rows.length === 0 ? (
        <div className="rise mt-8 text-center">
          <IdlePlug className="mx-auto w-full max-w-[220px]" />
          <p className="mt-2 text-[0.875rem] text-[var(--color-ink-muted)]">
            Nothing yet. Your charging sessions will appear here.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          <h2 className="px-1 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
            Recent sessions
          </h2>
          {rows.map((r, i) => {
            const mins = Math.round((r.durationSec ?? 0) / 60);
            const st = STATUS[r.status] ?? STATUS.completed;
            const running = r.status === "active";

            // Charge point ids are long and share a prefix across a fleet, so
            // the digits that tell two bays apart are at the end. An ordinary
            // ellipsis cuts exactly those off; keep the tail instead. The full
            // id stays available on hover.
            const shortId =
              r.chargerId.length > 10 ? `…${r.chargerId.slice(-6)}` : r.chargerId;
            const meta = [
              r.connectorType,
              // "max" dropped here, not on the bay list: in this row it pushed
              // the id tail off the end of the line on a phone, and the kWh
              // actually delivered is printed large beside it anyway.
              r.maxPowerKw ? `${r.maxPowerKw} kW` : null,
              shortId,
            ].filter(Boolean);

            const body = (
              <div className="flex items-stretch gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} />
                    <span className="truncate text-[0.9375rem] font-semibold text-[var(--color-ink)]">
                      {r.chargerName ?? r.chargerId}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-2 font-[family-name:var(--font-geist-mono)] text-[0.75rem] text-[var(--color-ink-muted)]">
                    <CalendarIcon size={14} className="shrink-0" />
                    {mytDate(r.startedAt)}
                    {running ? " · running" : ` · ${Math.floor(mins / 60)}h ${mins % 60}m`}
                  </div>

                  {meta.length > 0 ? (
                    <div className="mt-1.5 flex min-w-0 items-center gap-2 font-[family-name:var(--font-geist-mono)] text-[0.6875rem] text-[var(--color-ink-muted)]">
                      <ChargerIcon size={14} className="shrink-0" />
                      <span className="truncate" title={r.chargerId}>{meta.join(" | ")}</span>
                    </div>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-col items-end justify-between">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[0.5625rem] font-bold uppercase tracking-[0.08em] ${st.pill}`}
                  >
                    {st.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className="text-right">
                      <div className="tnum text-[1.125rem] font-bold leading-none text-[var(--color-ink)]">
                        {r.energyKwh !== null ? r.energyKwh.toFixed(1) : "—"}
                      </div>
                      <div className="mt-0.5 text-[0.625rem] text-[var(--color-ink-muted)]">kWh</div>
                    </div>
                    {/* Only a running session has somewhere to go. A chevron
                        on a finished one would point at nothing. */}
                    {running ? (
                      <ChevronRightIcon size={16} className="text-[var(--color-ink-muted)]" />
                    ) : null}
                  </div>
                </div>
              </div>
            );

            return (
              <Card key={r.id} index={i + 3} className="px-4 py-4">
                {running ? (
                  <Link href={`/session/${encodeURIComponent(r.transactionRef)}`} className="block">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </Card>
            );
          })}
        </div>
      )}

      <BottomNav active="history" />
    </main>
  );
}
