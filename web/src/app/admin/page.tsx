import Link from "next/link";
import { and, desc, eq, gte, ne, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { AdminNav } from "@/components/admin-nav";
import { DemoBanner } from "@/components/demo-banner";
import { PaymentControls } from "@/components/payment-admin";
import { SignOutButton } from "@/components/sign-out";
import { PageTitle } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { isPlagsiniLive } from "@/lib/env";
import { billRef, duration, myt, rm } from "@/lib/money";
import { getSettings } from "@/lib/settings";

/**
 * Every charge, newest first, with what is owed.
 *
 * The owner's day-to-day screen: see who charged, check the bank for their
 * transfer (the reference on each row is what the guest was told to type),
 * and mark it paid.
 */

const FILTERS = [
  { key: "unpaid", label: "Unpaid" },
  { key: "active", label: "Charging now" },
  { key: "paid", label: "Paid" },
  { key: "all", label: "All" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

const PAY: Record<string, string> = {
  unpaid: "bg-[#fbf1d9] text-[#956400]",
  paid: "bg-[#e3f8ee] text-[#0e8a5f]",
  waived: "bg-[#e1f0fd] text-[#1f6c9f]",
};

/** Start of the current month in Malaysian time. */
function monthStart(): Date {
  const now = new Date(Date.now() + 8 * 3_600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 8 * 3_600_000);
}

export default async function AdminSessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string }>;
}) {
  await requireAdmin();
  const { f } = await searchParams;
  const filter: Filter = FILTERS.some((x) => x.key === f) ? (f as Filter) : "unpaid";

  // "Unpaid" means finished and owing. A charge still running owes nothing yet.
  const where: Record<Filter, SQL | undefined> = {
    unpaid: and(eq(chargeSessions.paymentStatus, "unpaid"), ne(chargeSessions.status, "active")),
    active: eq(chargeSessions.status, "active"),
    paid: eq(chargeSessions.paymentStatus, "paid"),
    all: undefined,
  };

  const [site, rows, month, unpaidRows] = await Promise.all([
    getSettings(),
    db
      .select()
      .from(chargeSessions)
      .where(where[filter])
      .orderBy(desc(chargeSessions.startedAt))
      .limit(200),
    db.select().from(chargeSessions).where(gte(chargeSessions.startedAt, monthStart())),
    db
      .select({ amount: chargeSessions.amount, status: chargeSessions.status })
      .from(chargeSessions)
      .where(eq(chargeSessions.paymentStatus, "unpaid")),
  ]);

  const monthKwh = month.reduce((n, r) => n + (r.energyKwh ?? 0), 0);
  const monthCollected = month
    .filter((r) => r.paymentStatus === "paid")
    .reduce((n, r) => n + (r.amount ?? 0), 0);
  const outstanding = unpaidRows
    .filter((r) => r.status !== "active")
    .reduce((n, r) => n + (r.amount ?? 0), 0);

  const stats = [
    { label: "This month", value: `${monthKwh.toFixed(1)} kWh` },
    { label: "Collected", value: rm(monthCollected) },
    { label: "Outstanding", value: rm(outstanding) },
  ];

  return (
    <main className="app-panel mx-auto max-w-4xl px-5 pb-20 pt-8">
      <PageTitle eyebrow={site.siteName} title="Charging sessions" />
      <AdminNav active="sessions" />
      {!isPlagsiniLive() ? <DemoBanner /> : null}

      <div className="surface rise mt-6 grid grid-cols-3 divide-x divide-[var(--color-line)] overflow-hidden rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] shadow-[0_12px_32px_-12px_rgba(120,80,20,0.18)]">
        {stats.map((s) => (
          <div key={s.label} className="px-4 py-4">
            <div className="text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
              {s.label}
            </div>
            <div className="tnum mt-1 text-[1.0625rem] font-bold text-[var(--color-ink)] sm:text-[1.375rem]">
              {s.value}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 overflow-x-auto">
          {FILTERS.map((x) => (
            <Link
              key={x.key}
              href={`/admin?f=${x.key}`}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[0.75rem] font-medium ${
                filter === x.key
                  ? "bg-[var(--color-ink)] text-white"
                  : "border border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink-soft)]"
              }`}
            >
              {x.label}
            </Link>
          ))}
        </div>
        <a
          href="/api/admin/export"
          className="text-[0.75rem] font-medium text-[var(--color-ink-soft)] underline underline-offset-4"
        >
          Download CSV
        </a>
      </div>

      {rows.length === 0 ? (
        <p className="rise mt-8 text-center text-[0.875rem] text-[var(--color-ink-muted)]">Nothing here.</p>
      ) : (
        <div className="surface mt-4 overflow-hidden rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] shadow-[0_12px_32px_-12px_rgba(120,80,20,0.18)]">
          {rows.map((r) => (
            <div
              key={r.id}
              className="flex flex-col gap-3 border-b border-[var(--color-line)] px-5 py-4 last:border-0 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[0.9375rem] font-semibold text-[var(--color-ink)]">
                    {r.customerName}
                  </span>
                  <a href={`tel:${r.customerPhone}`} className="text-[0.8125rem] text-[var(--color-volt-deep)]">
                    {r.customerPhone}
                  </a>
                  {r.plate ? (
                    <span className="font-mono text-[0.6875rem] text-[var(--color-ink-muted)]">
                      {r.plate}
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 text-[0.75rem] text-[var(--color-ink-muted)]">
                  {billRef(r.id)} · {r.chargerName ?? r.chargerId} · {myt(r.startedAt)}
                </div>
                <div className="mt-0.5 text-[0.75rem] text-[var(--color-ink-muted)]">
                  {r.status === "active"
                    ? `Charging now · ${rm(r.ratePerKwh)} / kWh`
                    : `${r.energyKwh === null ? "—" : `${r.energyKwh.toFixed(2)} kWh`} × ${rm(r.ratePerKwh)} · ${duration(r.durationSec)}${
                        r.status === "expired"
                          ? " · auto-closed"
                          : r.status === "failed"
                            ? " · stop failed"
                            : ""
                      }`}
                </div>
                {r.customerPaidClaimAt && r.paymentStatus === "unpaid" ? (
                  <div className="mt-1.5 inline-block rounded-full bg-[#e1f0fd] px-2.5 py-0.5 text-[0.6875rem] font-medium text-[#1f6c9f]">
                    Guest says paid · {myt(r.customerPaidClaimAt)}
                  </div>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <div className="flex items-center gap-2">
                  {r.status !== "active" ? (
                    <span
                      className={`rounded-full px-2.5 py-1 text-[0.5625rem] font-bold uppercase tracking-[0.08em] ${
                        PAY[r.paymentStatus] ?? PAY.unpaid
                      }`}
                    >
                      {r.paymentStatus}
                    </span>
                  ) : null}
                  <span className="tnum text-[1.125rem] font-bold text-[var(--color-ink)]">
                    {r.status === "active" ? "…" : rm(r.amount)}
                  </span>
                </div>
                {r.status !== "active" ? (
                  <PaymentControls id={r.id} status={r.paymentStatus} needsAmount={r.amount === null} />
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <SignOutButton />
    </main>
  );
}
