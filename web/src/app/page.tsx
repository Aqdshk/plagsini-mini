import Link from "next/link";
import { redirect } from "next/navigation";
import { deviceSessions } from "@/lib/guest";
import { getSettings } from "@/lib/settings";
import { billRef, myt, rm } from "@/lib/money";
import { IdlePlug } from "@/components/art";
import { Card } from "@/components/ui";

/**
 * Home, for a guest opening the app without scanning.
 *
 * There is no bay list: a guest always starts from the QR sticker on the
 * charger they are standing at. What this page does offer is the charges this
 * phone has made, so an unpaid bill is one tap away, and a running charge
 * takes over the whole screen.
 */

const PAY: Record<string, { label: string; cls: string }> = {
  unpaid: { label: "Unpaid", cls: "bg-[#fbf1d9] text-[#956400]" },
  paid: { label: "Paid", cls: "bg-[#e3f8ee] text-[#0e8a5f]" },
  waived: { label: "No charge", cls: "bg-[#e1f0fd] text-[#1f6c9f]" },
};

export default async function HomePage() {
  const [site, sessions] = await Promise.all([getSettings(), deviceSessions()]);

  const running = sessions.find((s) => s.status === "active");
  if (running) redirect(`/session/${encodeURIComponent(running.transactionRef)}`);

  const owed = sessions
    .filter((s) => s.paymentStatus === "unpaid" && s.amount !== null)
    .reduce((n, s) => n + (s.amount ?? 0), 0);

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-14 pt-10">
      <header className="rise flex items-center gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-white/25 bg-black/40">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="#2cff9b" />
          </svg>
        </div>
        <div>
          <h1 className="text-[1.5rem] font-bold leading-tight tracking-[-0.03em] text-[var(--color-ink)]">
            {site.siteName}
          </h1>
          <p className="text-[0.8125rem] text-[var(--color-ink-muted)]">EV charging, pay after you charge</p>
        </div>
      </header>

      <Card index={1} className="mt-8 px-5 py-6 text-center">
        <IdlePlug className="mx-auto w-full max-w-[200px]" />
        <h2 className="mt-2 text-[1.25rem] font-bold text-[var(--color-ink)]">Scan the QR on the charger</h2>
        <p className="mt-1.5 text-[0.875rem] leading-[1.55] text-[var(--color-ink-muted)]">
          Open your phone camera and point it at the QR sticker on the charger. It opens the
          charger here with the price and how to start.
        </p>
      </Card>

      {owed > 0 ? (
        <p className="rise mt-4 rounded-[12px] bg-[var(--color-pending)] px-4 py-3 text-center text-[0.8125rem] text-[var(--color-pending-ink)]">
          You have <strong>{rm(owed)}</strong> unpaid. Tap a charge below to pay.
        </p>
      ) : null}

      {sessions.length > 0 ? (
        <div className="mt-8 space-y-3">
          <h2 className="px-1 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
            My charges
          </h2>
          {sessions.map((s, i) => {
            const pay = PAY[s.paymentStatus] ?? PAY.unpaid;
            return (
              <Card key={s.id} index={i + 2} className="px-4 py-4">
                <Link href={`/receipt/${encodeURIComponent(s.transactionRef)}`} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.9375rem] font-semibold text-[var(--color-ink)]">
                      {s.chargerName ?? s.chargerId}
                    </div>
                    <div className="mt-0.5 text-[0.75rem] text-[var(--color-ink-muted)]">
                      {myt(s.startedAt)} · {billRef(s.id)}
                    </div>
                    <div className="mt-0.5 text-[0.75rem] text-[var(--color-ink-muted)]">
                      {s.energyKwh === null ? "—" : `${s.energyKwh.toFixed(2)} kWh`}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className={`rounded-full px-2.5 py-1 text-[0.5625rem] font-bold uppercase tracking-[0.08em] ${pay.cls}`}>
                      {pay.label}
                    </span>
                    <span className="tnum text-[1.0625rem] font-bold text-[var(--color-ink)]">
                      {s.amount === null ? "—" : rm(s.amount)}
                    </span>
                  </div>
                </Link>
              </Card>
            );
          })}
        </div>
      ) : null}

      <p className="mt-10 text-center text-[0.75rem] text-[var(--color-ink-muted)]">
        <Link href="/login" className="underline underline-offset-4">Owner login</Link>
        {" · "}Powered by <span className="font-semibold text-[var(--color-ink-soft)]">PlagSini</span>
      </p>
    </main>
  );
}
