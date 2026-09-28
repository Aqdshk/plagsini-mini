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
  unpaid: "text-[var(--color-pending-ink)]",
  paid: "text-[var(--color-charging-ink)]",
  waived: "text-[var(--color-idle-ink)]",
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

      {/* The owner cannot take a single payment until there is a QR to pay
          into, and the Payment tab is easy to miss. Say so here, where they
          land after signing in. */}
      {!site.duitnowQr ? (
        <div className="neu-inset rise mt-6 flex flex-col gap-3 rounded-[24px] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-[0.875rem] font-bold text-[var(--color-pending-ink)]">DuitNow QR not set up</div>
            <div className="mt-0.5 text-[0.8125rem] text-[var(--color-ink-soft)]">
              Guests see it on the receipt to pay you. Upload it before anyone charges.
            </div>
          </div>
          <Link
            href="/admin/payment"
            className="neu-accent neu-press shrink-0 rounded-[16px] px-4 py-2.5 text-center text-[0.8125rem] font-bold"
          >
            Set up payment →
          </Link>
        </div>
      ) : null}

      {/* Three raised tiles rather than one panel split by hairlines: in soft
          UI a divider line is the one thing that reads as drawn on. */}
      <div className="rise mt-7 grid grid-cols-3 gap-3 sm:gap-5">
        {stats.map((s) => (
          <div key={s.label} className="neu min-w-0 rounded-[22px] px-3 py-4 sm:px-4">
            <div className="truncate text-[0.5625rem] font-bold uppercase tracking-[0.06em] text-[var(--color-ink-muted)] sm:text-[0.625rem] sm:tracking-[0.1em]">
              {s.label}
            </div>
            <div className="tnum mt-1.5 truncate text-[1rem] font-bold text-[var(--color-ink)] sm:text-[1.375rem]">
              {s.value}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        {/* A segmented control: one inset track, the chosen filter raised in
            it. No overflow clipping here, or the raised tab loses its shadow. */}
        <nav className="neu-inset grid w-full grid-cols-4 gap-1 rounded-[18px] p-1.5 sm:w-auto" aria-label="Filter sessions">
          {FILTERS.map((x) => (
            <Link
              key={x.key}
              href={`/admin?f=${x.key}`}
              aria-current={filter === x.key ? "page" : undefined}
              className={`rounded-[13px] px-1 py-2 text-center text-[0.6875rem] whitespace-nowrap transition sm:px-3.5 sm:text-[0.75rem] ${
                filter === x.key
                  ? "neu-sm font-bold text-[var(--color-volt-deep)]"
                  : "font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              {x.label}
            </Link>
          ))}
        </nav>
        <a
          href="/api/admin/export"
          className="neu-sm neu-press inline-flex items-center gap-2 rounded-[14px] px-4 py-2.5 text-[0.75rem] font-semibold text-[var(--color-ink-soft)]"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Download CSV
        </a>
      </div>

      {rows.length === 0 ? (
        <div className="neu-inset rise mt-6 rounded-[24px] px-5 py-10 text-center">
          <div className="text-[0.9375rem] font-semibold text-[var(--color-ink-soft)]">
            {filter === "unpaid"
              ? "Nothing owed right now"
              : filter === "active"
                ? "No one is charging"
                : filter === "paid"
                  ? "No paid sessions yet"
                  : "No sessions yet"}
          </div>
          <div className="mt-1 text-[0.8125rem] text-[var(--color-ink-muted)]">
            Sessions appear here as soon as a guest starts charging.
          </div>
        </div>
      ) : (
        <div className="surface mt-6 overflow-hidden rounded-[24px] neu">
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
                  <div className="neu-inset-sm mt-2 inline-block rounded-full px-3 py-1 text-[0.6875rem] font-semibold text-[var(--color-idle-ink)]">
                    Guest says paid · {myt(r.customerPaidClaimAt)}
                  </div>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <div className="flex items-center gap-2">
                  {r.status !== "active" ? (
                    <span
                      className={`neu-inset-sm rounded-full px-2.5 py-1 text-[0.5625rem] font-bold uppercase tracking-[0.08em] ${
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
