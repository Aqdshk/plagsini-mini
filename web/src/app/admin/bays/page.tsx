import Link from "next/link";
import { AdminNav } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth";
import { listAddableChargers, listBaysForAdmin } from "@/lib/chargers";
import { AddBayForm } from "@/components/bay-admin";
import { ownersOf } from "@/lib/membership";
import { rm } from "@/lib/money";
import { Card, PageTitle } from "@/components/ui";

export default async function BaysAdminPage() {
  await requireAdmin();
  const bays = await listBaysForAdmin();
  // null when there is no partner key yet, which the form renders differently
  // from an empty list.
  const available = await listAddableChargers();
  const owners = await ownersOf(bays.map((b) => b.chargePointId));

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-3xl px-5 pb-20 pt-8">
      <PageTitle eyebrow="Administration" title="Chargers" />
      <p className="rise mt-3 text-[0.875rem] text-[var(--color-ink-muted)]">
        Open a charger to edit it, set its owner, or retire it. Retiring hides it
        without deleting past charging records.
      </p>
      <AdminNav active="bays" />

      <h2 className="rise mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
        Registered chargers
      </h2>

      {bays.length === 0 ? (
        <p className="rise mt-4 text-[0.875rem] text-[var(--color-ink-muted)]">
          No chargers yet. Add the first one below.
        </p>
      ) : (
        <div className="surface mt-4 overflow-hidden rounded-[20px] neu">
          {bays.map((b) => {
            const o = owners.get(b.chargePointId);
            return (
              <Link
                key={b.id}
                href={`/admin/bays/${encodeURIComponent(b.chargePointId)}`}
                className="flex items-center gap-4 border-b border-[var(--color-line)] px-5 py-4 last:border-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[0.9375rem] font-semibold text-[var(--color-ink)]">
                    {b.name}
                    {b.active ? null : (
                      <span className="ml-2 text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">retired</span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[0.75rem] text-[var(--color-ink-muted)]">
                    {b.location ?? "No location set"} · <span className="font-mono">{b.chargePointId}</span>
                  </div>
                  <div className="mt-1 truncate text-[0.75rem] text-[var(--color-ink-soft)]">
                    {o?.owner ? `Owner ${o.owner}${o.members ? ` + ${o.members} shared` : ""}` : "Not paired"}
                    {" · "}
                    {!o?.owner || b.guestCharging ? "guests allowed" : "private"}
                    {" · "}
                    {rm(b.ratePerKwh)}/kWh
                  </div>
                </div>
                <span aria-hidden className="text-[var(--color-ink-muted)]">→</span>
              </Link>
            );
          })}
        </div>
      )}

      <h2 className="rise mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
        Add a charger
      </h2>
      <Card index={2} className="mt-4 p-5">
        <AddBayForm available={available} />
      </Card>
    </main>
  );
}
