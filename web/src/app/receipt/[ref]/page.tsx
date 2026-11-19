/* eslint-disable @next/next/no-img-element -- the QR is a data URL from the database */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sessionForDevice } from "@/lib/guest";
import { getSettings } from "@/lib/settings";
import { billRef, duration, myt, rm } from "@/lib/money";
import { ClaimPaidButton } from "@/components/charge-buttons";
import { SaveQrButton } from "@/components/save-qr";
import { BrandBar, Card } from "@/components/ui";

/**
 * The bill, shown the moment a charge ends.
 *
 * Laid out as a paper receipt: the total at the top, a torn edge, the
 * breakdown, then how to pay. Everything a guest needs to pay without asking
 * anyone: the total, the DuitNow QR, who it goes to, and a reference to type
 * into the transfer so the owner can match it. Payment is confirmed by the
 * owner, never by this page; "I have paid" only tells the owner to check.
 */

/**
 * Payment collection is switched off for now (Aqid, 2026-11-19): no pay pill,
 * no DuitNow QR, no "I have paid", and the total reads as an estimate. Set
 * back to true to restore the full pay flow; nothing else needs to change.
 */
const PAYMENT_ENABLED = false;

const PAY_PILL: Record<string, { label: string; cls: string }> = {
  unpaid: { label: "Unpaid", cls: "text-[var(--color-pending-ink)]" },
  paid: { label: "Paid", cls: "text-[var(--color-charging-ink)]" },
  waived: { label: "No charge", cls: "text-[var(--color-idle-ink)]" },
};

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-[0.8125rem] text-[var(--color-ink-muted)]">{label}</span>
      <span
        className={`tnum font-mono text-[0.875rem] ${strong ? "font-bold text-[var(--color-ink)]" : "text-[var(--color-ink-soft)]"}`}
      >
        {value}
      </span>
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
    <main className="app-panel mx-auto max-w-lg px-5 pb-14 pt-6">
      <BrandBar
        siteName={site.siteName}
        right={
          PAYMENT_ENABLED ? (
            <span className={`neu-sm rounded-full px-3.5 py-1.5 text-[0.75rem] font-bold ${pill.cls}`}>{pill.label}</span>
          ) : undefined
        }
      />

      {/* The receipt itself. */}
      <section
        className="neu-lg rise relative mt-7 rounded-[32px]"
        style={{ "--index": 1 } as React.CSSProperties}
      >
        <div className="px-6 pb-6 pt-7 text-center">
          <span className="neu inline-flex h-14 w-14 items-center justify-center rounded-full text-[var(--color-volt-deep)]">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <h1 className="mt-3 text-[1.375rem] font-extrabold tracking-[-0.02em] text-[var(--color-ink)]">
            {row.status === "expired" ? "Session closed" : "Charging complete"}
          </h1>
          <p className="text-[0.8125rem] text-[var(--color-ink-muted)]">
            {row.chargerName ?? row.chargerId} · {myt(row.startedAt)}
          </p>

          <div className="mt-5 text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
            {!PAYMENT_ENABLED ? "Estimated price" : unpaid ? "Total to pay" : "Total"}
          </div>
          <div className="neu-inset mx-auto mt-3 inline-block rounded-[24px] px-6 py-4">
            <div className="tnum font-mono text-[2.75rem] font-bold leading-none tracking-[-0.03em] text-[var(--color-volt-deep)]">
              {row.amount === null ? "—" : rm(row.amount)}
            </div>
          </div>
          {row.amount === null ? (
            <p className="mt-3 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-muted)]">
              The charger did not report the energy used. The owner will confirm the amount with you.
            </p>
          ) : null}
        </div>

        {/* A pressed groove between the total and the breakdown. */}
        <div aria-hidden className="neu-inset-sm mx-6 h-[6px] rounded-full" />

        <div className="px-6 pb-6 pt-5">
          <Row label="Energy" value={row.energyKwh === null ? "—" : `${row.energyKwh.toFixed(2)} kWh`} />
          <Row label="Rate" value={`${rm(row.ratePerKwh)}/kWh`} />
          <Row label="Duration" value={duration(row.durationSec)} />
          {row.lastSoc !== null ? <Row label="Final SOC" value={`${row.lastSoc.toFixed(0)}%`} /> : null}
          <Row label="Reference" value={reference} strong />
        </div>
      </section>

      {!PAYMENT_ENABLED ? null : unpaid ? (
        <>
          <Card index={2} className="mt-8 px-6 py-7 text-center">
            <h2 className="text-[1.125rem] font-extrabold text-[var(--color-ink)]">Please pay now</h2>
            <p className="mt-1 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-muted)]">
              Scan with your banking or e-wallet app, and put
            </p>
            <p className="neu-inset-sm mt-2 inline-block rounded-full px-5 py-2 font-mono text-[0.9375rem] font-bold text-[var(--color-volt-deep)]">
              {reference}
            </p>
            <p className="mt-1 text-[0.8125rem] text-[var(--color-ink-muted)]">as the reference.</p>

            {site.duitnowQr ? (
              <>
                <div className="neu-inset mx-auto mt-6 w-full max-w-[250px] rounded-[24px] p-4">
                  <img src={site.duitnowQr} alt="DuitNow QR" className="w-full rounded-[12px] bg-white" />
                </div>
                <SaveQrButton dataUrl={site.duitnowQr} reference={reference} />
              </>
            ) : (
              <p className="neu-inset-sm mt-5 rounded-[16px] px-4 py-3 text-[0.8125rem] text-[var(--color-pending-ink)]">
                The owner has not set up a payment QR yet. Please pay them directly.
              </p>
            )}

            {site.payeeName ? (
              <p className="mt-4 text-[0.875rem] text-[var(--color-ink-soft)]">
                Pay to <strong className="text-[var(--color-ink)]">{site.payeeName}</strong>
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
                <a className="font-bold text-[var(--color-volt-deep)]" href={`tel:${site.contactPhone}`}>
                  {site.contactPhone}
                </a>
              </p>
            ) : null}
          </Card>

          <div className="rise mt-8" style={{ "--index": 3 } as React.CSSProperties}>
            {row.customerPaidClaimAt ? (
              <p className="neu-inset-sm rounded-[18px] px-4 py-3 text-center text-[0.8125rem] font-semibold leading-[1.5] text-[var(--color-charging-ink)]">
                Thanks! The owner has been told you paid and will confirm it shortly.
              </p>
            ) : (
              <ClaimPaidButton transactionRef={row.transactionRef} />
            )}
          </div>
        </>
      ) : (
        <p className="rise mt-6 text-center text-[0.875rem] font-semibold text-[var(--color-ink-soft)]">
          {row.paymentStatus === "paid" ? "Payment received. Thank you!" : "Nothing to pay for this charge."}
        </p>
      )}

      <p className="mt-6 text-center">
        <Link href="/" className="text-[0.8125rem] font-semibold text-[var(--color-ink-muted)] underline underline-offset-4">
          My charges
        </Link>
      </p>
    </main>
  );
}
