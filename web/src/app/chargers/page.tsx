import Link from "next/link";
import { canStart, listBays } from "@/lib/chargers";
import { BottomNav, PageTitle } from "@/components/ui";
import { BayCard } from "@/components/bay-card";
import { DemoBanner } from "@/components/demo-banner";
import { requireStaff } from "@/lib/auth";
import { activeSessionFor, readLive } from "@/lib/charging";
import { isPlagsiniLive } from "@/lib/env";
import { SITE_NAME } from "@/lib/site";

export default async function ChargersPage() {
  const me = await requireStaff();
  const demo = !isPlagsiniLive();

  const bays = await listBays();
  const row = await activeSessionFor(me.id);
  const active = row
    ? await readLive(row.transactionRef, row.startedAt, row.chargerId)
    : null;

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] pt-8">
      <PageTitle eyebrow={SITE_NAME} title="Charge" />

      {demo ? <DemoBanner /> : null}

      {/* An in-progress session outranks everything else on the screen: it is
          the only thing the user reopened the app to check. */}
      {row && active ? (
        <Link href={`/session/${row.transactionRef}`} className="mt-8 block">
          <div
            className="rise overflow-hidden rounded-[12px] bg-[var(--color-night)] p-6"
            style={{ "--index": 1 } as React.CSSProperties}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[0.625rem] font-medium uppercase tracking-[0.12em] text-[var(--color-volt)]">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--color-volt)] opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--color-volt)]" />
                </span>
                Charging now
              </span>
              <span className="text-[0.8125rem] text-white/40">{active.chargerName}</span>
            </div>

            <div className="mt-5 flex items-end justify-between">
              <div className="flex items-baseline">
                <span className="tnum font-[family-name:var(--font-geist-mono)] text-[2.75rem] leading-none text-white">
                  {active.soc !== null ? Math.round(active.soc) : active.energyKwh.toFixed(1)}
                </span>
                <span className="ml-1 text-[1.125rem] text-white/40">
                  {active.soc !== null ? "%" : "kWh"}
                </span>
              </div>
              <div className="text-right">
                <div className="tnum font-[family-name:var(--font-geist-mono)] text-[1.125rem] text-white">
                  {active.powerKw.toFixed(1)}
                </div>
                <div className="text-[0.625rem] uppercase tracking-[0.1em] text-white/40">kW</div>
              </div>
            </div>
          </div>
        </Link>
      ) : null}

      <h2 className="rise mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
        Bays
      </h2>

      <div className="mt-4 space-y-3">
        {bays.map((c, i) => (
          <BayCard
            key={c.id}
            bay={c}
            initial={{ status: c.status, startable: canStart(c.status) }}
            mySessionRef={row?.chargerId === c.id ? row.transactionRef : null}
            index={i + 2}
          />
        ))}
      </div>

      <BottomNav active="chargers" />
    </main>
  );
}
