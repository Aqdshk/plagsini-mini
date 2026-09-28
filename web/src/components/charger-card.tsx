import Link from "next/link";
import type { BayView } from "@/lib/chargers";
import { canStart } from "@/lib/chargers";
import { rm } from "@/lib/money";
import { LiveStatusBadge } from "@/components/live-bay";

/**
 * One charger on the dashboard.
 *
 * The whole card opens that charger's own page, the same page its QR sticker
 * opens, so a guest browsing the list and a guest scanning the sticker land in
 * the same place. The status badge polls, so a charger freeing up while the
 * list is open shows as free without a refresh.
 */
export function ChargerCard({ bay, index }: { bay: BayView; index: number }) {
  const initial = { status: bay.status, startable: canStart(bay.status) };
  const specs = [bay.connectorType !== "—" ? bay.connectorType : null, bay.maxPowerKw ? `${bay.maxPowerKw} kW` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={`/c/${encodeURIComponent(bay.id)}`}
      className="neu neu-press rise flex items-center gap-4 rounded-[26px] px-4 py-4"
      style={{ "--index": index } as React.CSSProperties}
    >
      <span className="neu-inset flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[var(--color-volt-deep)]">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="currentColor" />
        </svg>
      </span>

      <div className="min-w-0 flex-1">
        <div className="truncate text-[1rem] font-bold text-[var(--color-ink)]">{bay.name}</div>
        {bay.location ? (
          <div className="truncate text-[0.75rem] text-[var(--color-ink-muted)]">{bay.location}</div>
        ) : null}
        <div className="mt-2">
          <LiveStatusBadge id={bay.id} initial={initial} />
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
        <div className="tnum text-[1.0625rem] font-extrabold leading-none text-[var(--color-volt-deep)]">
          {rm(bay.ratePerKwh)}
        </div>
        <div className="text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">
          per kWh
        </div>
        {specs ? <div className="mt-1 text-[0.6875rem] text-[var(--color-ink-muted)]">{specs}</div> : null}
      </div>
    </Link>
  );
}
