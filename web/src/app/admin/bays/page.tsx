import { AdminNav } from "@/components/admin-nav";
import { requireAdmin } from "@/lib/auth";
import { listAddableChargers, listBaysForAdmin } from "@/lib/chargers";
import { AddBayForm, EditBayForm, ToggleBayButton } from "@/components/bay-admin";
import { rm } from "@/lib/money";
import { Card, PageTitle } from "@/components/ui";

export default async function BaysAdminPage() {
  await requireAdmin();
  const bays = await listBaysForAdmin();
  // null when there is no partner key yet, which the form renders differently
  // from an empty list.
  const available = await listAddableChargers();

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-3xl px-5 pb-20 pt-8">
      <PageTitle eyebrow="Administration" title="Chargers" />
      <p className="rise mt-3 text-[0.875rem] text-[var(--color-ink-muted)]">
        Chargers registered here can be started by guests who scan their QR code.
        Each has its own price per kWh. Retiring one hides it without deleting
        past charging records.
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
        <div className="surface mt-4 overflow-hidden rounded-[20px] bg-[var(--color-surface)] shadow-[0_18px_44px_rgba(0,0,0,0.28)]">
          {bays.map((b) => (
            <div
              key={b.id}
              className={`border-b border-[var(--color-line)] px-5 py-4 last:border-0 ${
                b.active ? "" : "[&_*]:text-[var(--color-ink-muted)]"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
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
                  {b.chargePointId} · {b.connectorType ?? "—"} · {b.maxPowerKw ?? "—"} kW ·{" "}
                  <span className="font-semibold text-[var(--color-ink)]">{rm(b.ratePerKwh)}/kWh</span>
                </div>
              </div>
              <ToggleBayButton id={b.id} active={b.active} />
              </div>
              {b.active ? (
                <EditBayForm id={b.id} name={b.name} location={b.location} ratePerKwh={b.ratePerKwh} />
              ) : null}
            </div>
          ))}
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
