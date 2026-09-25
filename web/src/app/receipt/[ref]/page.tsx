/* eslint-disable @next/next/no-img-element -- the QR is a data URL from the database */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sessionForDevice } from "@/lib/guest";
import { getSettings } from "@/lib/settings";
import { billRef, duration, myt, rm } from "@/lib/money";
import { ClaimPaidButton } from "@/components/charge-buttons";
import { Card } from "@/components/ui";

/**
 * The bill, shown the moment a charge ends.
 *
 * Everything a guest needs to pay without asking anyone: the total, the
 * DuitNow QR, who it goes to, and a reference to type into the transfer so the
 * owner can match it. Payment is confirmed by the owner, never by this page;
 * "I have paid" only tells the owner to go and check.
 */

const PAY_PILL: Record<string, { label: string; cls: string }> = {
  unpaid: { label: "Unpaid", cls: "bg-[#fbf1d9] text-[#956400]" },
  paid: { label: "Paid", cls: "bg-[#e3f8ee] text-[#0e8a5f]" },
  waived: { label: "No charge", cls: "bg-[#e1f0fd] text-[#1f6c9f]" },
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-5 py-3">
      <span className="text-[0.8125rem] text-[var(--color-ink-muted)]">{label}</span>
      <span className="tnum text-[0.875rem] font-medium text-[var(--color-ink)]">{value}</span>
    </div>
  );
}

export default async function ReceiptPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const row = await sessionForDevice(decodeURIComponent(ref));
  if (!row) notFound();
  if (row.status === "active") redirect(`/session/${encodeURIComponent(row.transactionRef)}`);

  const site = await getSettings();
  const pill = PAY_PILL[row.paymentStatus] ?? PAY_PILL.unpaid;
  const unpaid = row.paymentStatus === "unpaid";
  const reference = billRef(row.id);

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-14 pt-8">
      <header className="rise text-center">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-[var(--color-volt)]">
          {site.siteName}
        </p>
        <h1 className="mt-2 text-[2rem] font-bold leading-[1.1] tracking-[-0.035em] text-[var(--color-ink)]">
          {row.status === "expired" ? "Session closed" : "Charging complete"}
        </h1>
        <p className="mt-1.5 text-[0.875rem] text-[var(--color-ink-muted)]">
          {row.chargerName ?? row.chargerId} · {myt(row.startedAt)}
        </p>
      </header>

      <Card index={1} className="mt-6 px-5 py-6 text-center">
        <div className="flex justify-center">
          <span className={`rounded-full px-3 py-1 text-[0.625rem] font-bold uppercase tracking-[0.1em] ${pill.cls}`}>
            {pill.label}
          </span>
        </div>
        <div className="mt-3 text-[0.75rem] font-semibold uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
          Total to pay
        </div>
        <div className="tnum mt-1 text-[3rem] font-bold leading-none tracking-[-0.03em] text-[var(--color-ink)]">
          {row.amount === null ? "—" : rm(row.amount)}
        </div>
        {row.amount === null ? (
          <p className="mt-3 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-muted)]">
            The charger did not report the energy used. The owner will confirm the amount with you.
          </p>
        ) : null}
      </Card>

      <Card index={2} className="mt-4 divide-y divide-[var(--color-line)]">
        <Row label="Energy" value={row.energyKwh === null ? "—" : `${row.energyKwh.toFixed(2)} kWh`} />
        <Row label="Rate" value={`${rm(row.ratePerKwh)} / kWh`} />
        <Row label="Duration" value={duration(row.durationSec)} />
        {row.lastSoc !== null ? <Row label="Final SOC" value={`${row.lastSoc.toFixed(0)}%`} /> : null}
        <Row label="Reference" value={reference} />
      </Card>

      {unpaid ? (
        <>
          <Card index={3} className="mt-4 px-5 py-6 text-center">
            <h2 className="text-[1.125rem] font-bold text-[var(--color-ink)]">Please pay now</h2>
            <p className="mt-1 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-muted)]">
              Scan with your banking or e-wallet app. Put <strong className="text-[var(--color-ink)]">{reference}</strong> as
              the reference.
            </p>

            {site.duitnowQr ? (
              <img
                src={site.duitnowQr}
                alt="DuitNow QR"
                className="mx-auto mt-5 w-full max-w-[260px] rounded-[12px] border border-[var(--color-line)]"
              />
            ) : (
              <p className="mt-5 rounded-[12px] bg-[var(--color-pending)] px-4 py-3 text-[0.8125rem] text-[var(--color-pending-ink)]">
                The owner has not set up a payment QR yet. Please pay them directly.
              </p>
            )}

            {site.payeeName ? (
              <p className="mt-4 text-[0.875rem] text-[var(--color-ink)]">
                Pay to <strong>{site.payeeName}</strong>
              </p>
            ) : null}
            {site.paymentNote ? (
              <p className="mt-2 whitespace-pre-line text-[0.8125rem] leading-[1.5] text-[var(--color-ink-muted)]">
                {site.paymentNote}
              </p>
            ) : null}
            {site.contactPhone ? (
              <p className="mt-3 text-[0.8125rem] text-[var(--color-ink-muted)]">
                Questions? Call or WhatsApp{" "}
                <a className="font-semibold text-[#08a978]" href={`tel:${site.contactPhone}`}>
                  {site.contactPhone}
                </a>
              </p>
            ) : null}
          </Card>

          <div className="rise mt-6" style={{ "--index": 4 } as React.CSSProperties}>
            {row.customerPaidClaimAt ? (
              <p className="rounded-[12px] bg-[var(--color-idle)] px-4 py-3 text-center text-[0.8125rem] leading-[1.5] text-[var(--color-idle-ink)]">
                Thanks. The owner has been told you paid and will confirm it shortly.
              </p>
            ) : (
              <ClaimPaidButton transactionRef={row.transactionRef} />
            )}
          </div>
        </>
      ) : (
        <p className="rise mt-6 text-center text-[0.875rem] text-[var(--color-ink-soft)]">
          {row.paymentStatus === "paid" ? "Payment received. Thank you!" : "Nothing to pay for this charge."}
        </p>
      )}

      <p className="mt-6 text-center">
        <Link href="/" className="text-[0.8125rem] font-medium text-[var(--color-ink-muted)] underline underline-offset-4">
          My charges
        </Link>
      </p>
    </main>
  );
}
