import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions, chargers } from "@/db/schema";
import { adminGuestChargingAction, adminReleaseChargerAction, adminUnpairAction } from "@/app/actions/users-admin";
import { ConfirmSubmit, SwitchButton } from "@/components/account-forms";
import { AdminNav } from "@/components/admin-nav";
import { EditBayForm, ToggleBayButton } from "@/components/bay-admin";
import { DeleteChargerForm, SetOwnerForm } from "@/components/user-admin";
import { Card, PageTitle, SectionLabel, StatusBadge } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getBay } from "@/lib/chargers";
import { membersOf } from "@/lib/membership";
import { billRef, myt, rm } from "@/lib/money";

/** One charger: details and price, owner and shared users, guests, history, retire or delete. */
export default async function AdminChargerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = decodeURIComponent((await params).id);
  const [row] = await db.select().from(chargers).where(eq(chargers.chargePointId, id)).limit(1);
  if (!row) notFound();

  const [bay, members, recent] = await Promise.all([
    row.active ? getBay(row.chargePointId) : null,
    membersOf(row.chargePointId),
    db.select().from(chargeSessions).where(eq(chargeSessions.chargerId, row.chargePointId)).orderBy(desc(chargeSessions.startedAt)).limit(15),
  ]);
  const owner = members.find((m) => m.role === "owner") ?? null;

  return (
    <main className="app-panel mx-auto max-w-3xl px-5 pb-20 pt-8">
      <PageTitle eyebrow="Charger" title={row.name} back={{ href: "/admin/bays", label: "All chargers" }} />
      <AdminNav active="bays" />
      <div className="rise mt-4 flex flex-wrap items-center gap-3 text-[0.875rem] text-[var(--color-ink-muted)]">
        <span>
          {row.location ?? "No location"} · <span className="font-mono">{row.chargePointId}</span>
        </span>
        {bay ? <StatusBadge status={bay.status} /> : <span className="uppercase tracking-[0.08em]">retired</span>}
      </div>

      <Card index={2} className="mt-6 p-5">
        <SectionLabel className="mb-1">Details and price</SectionLabel>
        <EditBayForm
          id={row.id}
          name={row.name}
          location={row.location}
          connectorType={row.connectorType}
          maxPowerKw={row.maxPowerKw}
          ratePerKwh={row.ratePerKwh}
        />
      </Card>

      <Card index={3} className="mt-6 p-5">
        <SectionLabel className="mb-4">Owner and shared users</SectionLabel>
        {members.length === 0 ? (
          <p className="mb-5 text-[0.875rem] text-[var(--color-ink-soft)]">
            Not paired. The first account to pair it from its QR becomes the owner, or set one here.
          </p>
        ) : (
          <ul className="mb-5 space-y-3">
            {members.map((m) => (
              <li key={m.userId} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/admin/users/${m.userId}`} className="block truncate text-[0.9375rem] font-semibold text-[var(--color-ink)] hover:underline">
                    {m.username}
                  </Link>
                  <div className="truncate text-[0.75rem] text-[var(--color-ink-muted)]">
                    {m.phone} · {m.plate} · {m.role === "owner" ? "Owner" : "Shared"}
                  </div>
                </div>
                <form action={adminUnpairAction}>
                  <input type="hidden" name="chargerId" value={row.chargePointId} />
                  <input type="hidden" name="userId" value={m.userId} />
                  <ConfirmSubmit
                    message={m.role === "owner" ? `Remove ${m.username} as owner? This unpairs the charger for everyone.` : `Remove ${m.username}?`}
                  >
                    {m.role === "owner" ? "Unpair" : "Remove"}
                  </ConfirmSubmit>
                </form>
              </li>
            ))}
          </ul>
        )}
        <SetOwnerForm chargerId={row.chargePointId} hasOwner={Boolean(owner)} />
        {members.length > 1 ? (
          <form action={adminReleaseChargerAction} className="mt-4">
            <input type="hidden" name="chargerId" value={row.chargePointId} />
            <ConfirmSubmit message={`Unpair ${row.name} from everyone?`}>Unpair everyone</ConfirmSubmit>
          </form>
        ) : null}
      </Card>

      <Card index={4} className="mt-6 p-5">
        <SectionLabel className="mb-3">Guest charging</SectionLabel>
        {owner ? (
          <form action={adminGuestChargingAction} className="flex items-center justify-between gap-4">
            <input type="hidden" name="chargerId" value={row.chargePointId} />
            <input type="hidden" name="on" value={row.guestCharging ? "false" : "true"} />
            <p className="text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">
              {row.guestCharging ? "On: anyone who scans its QR can charge." : "Off: only the owner and shared users can charge."}
            </p>
            <SwitchButton on={row.guestCharging} label="Allow guests to charge" />
          </form>
        ) : (
          <p className="text-[0.8125rem] text-[var(--color-ink-soft)]">Open to guests while it has no owner.</p>
        )}
      </Card>

      <section className="mt-8">
        <SectionLabel className="mb-3">Recent charges</SectionLabel>
        <div className="surface neu overflow-hidden rounded-[20px]">
          {recent.length === 0 ? (
            <p className="px-5 py-6 text-center text-[0.875rem] text-[var(--color-ink-muted)]">No charges yet.</p>
          ) : (
            recent.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-3 last:border-0">
                <span className="min-w-0 truncate text-[0.8125rem] text-[var(--color-ink-soft)]">
                  {billRef(s.id)} · {s.customerName}
                  {s.userId === null ? " (guest)" : ""} · {myt(s.startedAt)}
                </span>
                <span className="tnum shrink-0 text-[0.875rem] font-bold text-[var(--color-ink)]">
                  {s.status === "active" ? "Charging" : rm(s.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="mt-10 flex flex-wrap items-start gap-6">
        <ToggleBayButton id={row.id} active={row.active} />
        {recent.length === 0 ? <DeleteChargerForm chargerId={row.chargePointId} name={row.name} /> : null}
      </section>
    </main>
  );
}
