import Link from "next/link";
import { redirect } from "next/navigation";
import { deviceSessions } from "@/lib/guest";
import { getSettings } from "@/lib/settings";
import { billRef, myt, rm } from "@/lib/money";
import { BrandBar, Card, SectionLabel } from "@/components/ui";

/**
 * Home, for a guest opening the app without scanning.
 *
 * There is no charger list: a guest always starts from the QR sticker on the
 * charger they are standing at. What this page does offer is the charges this
 * phone has made, so an unpaid bill is one tap away, and a running charge
 * takes over the whole screen.
 */

const PAY: Record<string, { label: string; cls: string }> = {
  unpaid: { label: "Unpaid", cls: "bg-[var(--color-pending)] text-[var(--color-pending-ink)]" },
  paid: { label: "Paid", cls: "bg-[var(--color-charging)] text-[var(--color-charging-ink)]" },
  waived: { label: "No charge", cls: "bg-[var(--color-idle)] text-[var(--color-idle-ink)]" },
};

/** A phone framing a QR code: what the guest is about to do. */
function ScanArt() {
  return (
    <svg viewBox="0 0 120 120" className="h-24 w-24" aria-hidden>
      <rect x="30" y="8" width="60" height="104" rx="12" fill="var(--color-ink)" />
      <rect x="35" y="18" width="50" height="84" rx="6" fill="#ffffff" />
      <g fill="var(--color-ink)">
        <rect x="44" y="34" width="12" height="12" rx="2" />
        <rect x="64" y="34" width="12" height="12" rx="2" />
        <rect x="44" y="54" width="12" height="12" rx="2" />
        <rect x="66" y="56" width="4" height="4" />
        <rect x="72" y="62" width="4" height="4" />
        <rect x="64" y="64" width="4" height="4" />
      </g>
      <rect x="38" y="48" width="44" height="3" rx="1.5" fill="var(--color-volt)" className="live-dot" />
      <circle cx="98" cy="22" r="10" fill="var(--color-volt)" />
      <path d="M99 16l-4 6h3l-1 5 4-6h-3l1-5Z" fill="var(--color-ink)" />
    </svg>
  );
}

export default async function HomePage() {
  const [site, sessions] = await Promise.all([getSettings(), deviceSessions()]);

  const running = sessions.find((s) => s.status === "active");
  if (running) redirect(`/session/${encodeURIComponent(running.transactionRef)}`);

  const unpaid = sessions.filter((s) => s.paymentStatus === "unpaid" && s.amount !== null);
  const owed = unpaid.reduce((n, s) => n + (s.amount ?? 0), 0);

  return (
    <main className="app-panel mx-auto max-w-lg px-5 pb-14 pt-6">
      <BrandBar siteName={site.siteName} />

      <section
        className="rise mt-6 overflow-hidden rounded-[28px] bg-[linear-gradient(150deg,#fff7e6_0%,#ffe7b3_100%)] px-6 py-6"
        style={{ "--index": 1 } as React.CSSProperties}
      >
        <div className="flex items-center gap-4">
          <ScanArt />
          <div>
            <h1 className="text-[1.5rem] font-extrabold leading-[1.1] tracking-[-0.03em] text-[var(--color-ink)]">
              Scan to charge
            </h1>
            <p className="mt-1.5 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">
              Point your phone camera at the QR sticker on the charger.
            </p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          {["Scan", "Charge", "Pay after"].map((t, i) => (
            <div key={t} className="rounded-[16px] bg-white/70 px-2 py-2.5">
              <div className="text-[0.625rem] font-bold text-[var(--color-volt-deep)]">STEP {i + 1}</div>
              <div className="text-[0.8125rem] font-bold text-[var(--color-ink)]">{t}</div>
            </div>
          ))}
        </div>
      </section>

      {owed > 0 ? (
        <Link
          href={`/receipt/${encodeURIComponent(unpaid[0].transactionRef)}`}
          className="rise mt-4 flex items-center justify-between gap-3 rounded-[20px] bg-[var(--color-ink)] px-5 py-4 text-white"
          style={{ "--index": 2 } as React.CSSProperties}
        >
          <div>
            <div className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-white/55">To pay</div>
            <div className="tnum font-mono text-[1.5rem] font-semibold text-[var(--color-volt)]">{rm(owed)}</div>
          </div>
          <span className="rounded-full bg-[var(--color-volt)] px-4 py-2 text-[0.8125rem] font-bold text-[var(--color-ink)]">
            Pay now →
          </span>
        </Link>
      ) : null}

      {sessions.length > 0 ? (
        <div className="mt-8">
          <SectionLabel className="px-1">My charges</SectionLabel>
          <Card index={3} className="mt-3 divide-y divide-[var(--color-line)] overflow-hidden">
            {sessions.map((s) => {
              const pay = PAY[s.paymentStatus] ?? PAY.unpaid;
              return (
                <Link
                  key={s.id}
                  href={`/receipt/${encodeURIComponent(s.transactionRef)}`}
                  className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-[var(--color-canvas)]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-volt-soft)] text-[var(--color-volt-deep)]">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="currentColor" />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.9375rem] font-bold text-[var(--color-ink)]">
                      {s.chargerName ?? s.chargerId}
                    </div>
                    <div className="truncate text-[0.75rem] text-[var(--color-ink-muted)]">
                      {myt(s.startedAt)} · {s.energyKwh === null ? "—" : `${s.energyKwh.toFixed(2)} kWh`} · {billRef(s.id)}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="tnum font-mono text-[0.9375rem] font-semibold text-[var(--color-ink)]">
                      {s.amount === null ? "—" : rm(s.amount)}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[0.625rem] font-bold ${pay.cls}`}>{pay.label}</span>
                  </div>
                </Link>
              );
            })}
          </Card>
        </div>
      ) : null}

      <p className="mt-10 text-center text-[0.75rem] text-[var(--color-ink-muted)]">
        <Link href="/login" className="underline underline-offset-4">Owner login</Link>
        {" · "}Powered by <span className="font-bold text-[var(--color-ink-soft)]">PlagSini</span>
      </p>
    </main>
  );
}
