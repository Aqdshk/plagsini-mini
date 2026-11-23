import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions, chargerMembers, users } from "@/db/schema";
import { adminDeleteUserAction, adminToggleUserAction, adminUnpairAction } from "@/app/actions/users-admin";
import { ConfirmSubmit } from "@/components/account-forms";
import { AdminNav } from "@/components/admin-nav";
import { EditUserForm, PairChargerForm, SetPasswordForm } from "@/components/user-admin";
import { Card, PageTitle, SectionLabel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { listBaysForAdmin } from "@/lib/chargers";
import { ownersOf } from "@/lib/membership";
import { billRef, myt, rm } from "@/lib/money";

/** One user: details, chargers, password, recent charges, disable or delete. */
export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) notFound();

  const [pairs, bays, recent] = await Promise.all([
    db
      .select({ chargerId: chargerMembers.chargerId, role: chargerMembers.role })
      .from(chargerMembers)
      .where(eq(chargerMembers.userId, id)),
    listBaysForAdmin(),
    db.select().from(chargeSessions).where(eq(chargeSessions.userId, id)).orderBy(desc(chargeSessions.startedAt)).limit(20),
  ]);
  const names = new Map(bays.map((b) => [b.chargePointId, b.name]));
  const owners = await ownersOf(bays.map((b) => b.chargePointId));
  const pairedIds = new Set(pairs.map((p) => p.chargerId));
  const pairable = bays
    .filter((b) => b.active && !pairedIds.has(b.chargePointId))
    .map((b) => ({ id: b.chargePointId, name: b.name, owner: owners.get(b.chargePointId)?.owner ?? null }));

  return (
    <main className="app-panel mx-auto max-w-3xl px-5 pb-20 pt-8">
      <PageTitle eyebrow="User" title={user.username} />
      <AdminNav active="users" />
      <p className="rise mt-4 text-[0.875rem] text-[var(--color-ink-muted)]">
        Joined {myt(user.createdAt)} · {user.active ? "active" : <span className="text-[var(--color-fault-ink)]">disabled</span>}
      </p>

      <Card index={2} className="mt-6 p-5">
        <SectionLabel className="mb-4">Details</SectionLabel>
        <EditUserForm id={user.id} username={user.username} phone={user.phone} plate={user.plate} />
      </Card>

      <Card index={3} className="mt-6 p-5">
        <SectionLabel className="mb-4">Chargers</SectionLabel>
        {pairs.length === 0 ? (
          <p className="mb-4 text-[0.875rem] text-[var(--color-ink-muted)]">Not paired to any charger.</p>
        ) : (
          <ul className="mb-5 space-y-3">
            {pairs.map((p) => (
              <li key={p.chargerId} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/admin/bays/${encodeURIComponent(p.chargerId)}`} className="block truncate text-[0.9375rem] font-semibold text-[var(--color-ink)] hover:underline">
                    {names.get(p.chargerId) ?? p.chargerId}
                  </Link>
                  <div className="font-mono text-[0.6875rem] text-[var(--color-ink-muted)]">
                    {p.chargerId} · {p.role === "owner" ? "owner" : "shared"}
                  </div>
                </div>
                <form action={adminUnpairAction}>
                  <input type="hidden" name="userId" value={user.id} />
                  <input type="hidden" name="chargerId" value={p.chargerId} />
                  <ConfirmSubmit
                    message={p.role === "owner" ? "Remove the owner? This unpairs the charger for everyone." : "Remove this user from the charger?"}
                  >
                    {p.role === "owner" ? "Unpair" : "Remove"}
                  </ConfirmSubmit>
                </form>
              </li>
            ))}
          </ul>
        )}
        <PairChargerForm id={user.id} chargers={pairable} />
      </Card>

      <Card index={4} className="mt-6 p-5">
        <SectionLabel className="mb-4">Reset password</SectionLabel>
        <SetPasswordForm id={user.id} />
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
                  {billRef(s.id)} · {s.chargerName ?? s.chargerId} · {myt(s.startedAt)}
                </span>
                <span className="tnum shrink-0 text-[0.875rem] font-bold text-[var(--color-ink)]">
                  {s.status === "active" ? "Charging" : rm(s.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="mt-10 flex flex-wrap items-center gap-4">
        <form action={adminToggleUserAction}>
          <input type="hidden" name="userId" value={user.id} />
          <input type="hidden" name="active" value={user.active ? "false" : "true"} />
          <button type="submit" className="neu-sm neu-press rounded-full px-5 py-2.5 text-[0.8125rem] font-bold text-[var(--color-ink)]">
            {user.active ? "Disable account" : "Enable account"}
          </button>
        </form>
        <form action={adminDeleteUserAction}>
          <input type="hidden" name="userId" value={user.id} />
          <ConfirmSubmit message={`Delete ${user.username}? Their charges stay in the records; chargers they own become unpaired.`}>
            Delete account
          </ConfirmSubmit>
        </form>
      </section>
    </main>
  );
}
