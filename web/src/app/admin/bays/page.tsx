import { AdminNav } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth";
import { listAddableChargers, listBaysForAdmin } from "@/lib/chargers";
import { AddBayForm, ToggleBayButton } from "@/components/bay-admin";
import { Card, PageTitle } from "@/components/ui";

export default async function BaysAdminPage() {
  await requireAdmin();
  const bays = await listBaysForAdmin();
  // null when there is no partner key yet, which the form renders differently
  // from an empty list.
  const available = await listAddableChargers();

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-3xl px-5 pb-20 pt-8">
      <PageTitle eyebrow="Administration" title="Charging bays" />
      <p className="rise mt-3 text-[0.875rem] text-[var(--color-ink-muted)]">
        Bays registered here appear to staff and can be started from the app.
        Retiring a bay hides it without deleting past charging records.
      </p>
      <AdminNav active="bays" />

      <h2 className="rise mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
        Registered bays
      </h2>

      {bays.length === 0 ? (
        <p className="rise mt-4 text-[0.875rem] text-[var(--color-ink-muted)]">
          No bays yet. Add the first one below.
        </p>
      ) : (
        <div className="surface mt-4 overflow-hidden rounded-[20px] bg-[var(--color-surface)] shadow-[0_18px_44px_rgba(0,0,0,0.28)]">
          {bays.map((b) => (
            <div
              key={b.id}
              className={`flex items-center justify-between gap-4 border-b border-[var(--color-line)] px-5 py-4 last:border-0 ${
                b.active ? "" : "[&_*]:text-[var(--color-ink-muted)]"
              }`}
            >
              <div className="min-w-0">
                <div className="text-[0.9375rem] font-medium text-[var(--color-ink)]">
                  {b.name}
                  {b.active ? null : (
                    <span className="ml-2 text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">
                      retired
                    </span>
                  )}
                </div>
                <div className="mt-0.5 truncate text-[0.75rem] text-[var(--color-ink-muted)]">
                  {b.location ?? "No location set"}
                </div>
                <div className="mt-1 font-[family-name:var(--font-geist-mono)] text-[0.6875rem] text-[var(--color-ink-muted)]">
                  {b.chargePointId} · {b.connectorType ?? "—"} · {b.maxPowerKw ?? "—"} kW
                </div>
              </div>
              <ToggleBayButton id={b.id} active={b.active} />
            </div>
          ))}
        </div>
      )}

      <h2 className="rise mt-10 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
        Add a bay
      </h2>
      <Card index={2} className="mt-4 p-5">
        <AddBayForm available={available} />
      </Card>
    </main>
  );
}
