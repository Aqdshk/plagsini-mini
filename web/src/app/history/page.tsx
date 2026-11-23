import Link from "next/link";
import { TabBar } from "@/components/tab-bar";
import { BrandBar, Card, PageTitle } from "@/components/ui";
import { userSessionList, userTotals } from "@/lib/history";
import { billRef, duration, myt, rm } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { requireUser } from "@/lib/users";

/** This account's totals and each of its charges. Amounts are estimates. */
export default async function HistoryPage() {
  const user = await requireUser("/history");
  const [site, totals, sessions] = await Promise.all([getSettings(), userTotals(user.id), userSessionList(user.id)]);

  const stats = [
    { label: "Energy", value: `${totals.energyKwh.toFixed(1)} kWh` },
    { label: "Est. total", value: rm(totals.amount) },
    { label: "Time", value: duration(totals.durationSec) },
  ];

  return (
    <main className="app-panel mx-auto max-w-lg px-5 pt-6">
      <BrandBar siteName={site.siteName} />
      <div className="mt-8">
        <PageTitle title="History" />
      </div>

      <div className="rise mt-6 grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="neu min-w-0 rounded-[20px] px-2 py-4 text-center">
            <div className="tnum truncate text-[0.9375rem] font-extrabold text-[var(--color-ink)]">{s.value}</div>
            <div className="mt-1 text-[0.6875rem] text-[var(--color-ink-muted)]">{s.label}</div>
          </div>
        ))}
      </div>

      {sessions.length === 0 ? (
        <Card index={3} className="mt-6 px-5 py-6 text-center text-[0.875rem] text-[var(--color-ink-soft)]">
          Your charges will appear here.
        </Card>
      ) : (
        <ul className="mt-6 space-y-3">
          {sessions.map((s) => {
            const running = s.status === "active";
            return (
              <li key={s.id}>
                <Link
                  href={`/${running ? "session" : "receipt"}/${encodeURIComponent(s.transactionRef)}`}
                  className="neu neu-press flex items-center justify-between gap-4 rounded-[22px] px-5 py-4"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[0.9375rem] font-bold text-[var(--color-ink)]">{s.chargerName ?? s.chargerId}</div>
                    <div className="truncate text-[0.75rem] text-[var(--color-ink-muted)]">
                      {billRef(s.id)} · {myt(s.startedAt)}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {running ? (
                      <span className="text-[0.8125rem] font-bold text-[var(--color-charging-ink)]">Charging</span>
                    ) : (
                      <>
                        <div className="tnum text-[0.9375rem] font-bold text-[var(--color-ink)]">
                          {s.energyKwh === null ? "—" : `${s.energyKwh.toFixed(2)} kWh`}
                        </div>
                        <div className="text-[0.75rem] text-[var(--color-ink-muted)]">{rm(s.amount)}</div>
                      </>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <TabBar active="history" />
    </main>
  );
}
