import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { canStart, getBay } from "@/lib/chargers";
import { currentDeviceHash, lastDetails } from "@/lib/guest";
import { getSettings } from "@/lib/settings";
import { rm } from "@/lib/money";
import { isPlagsiniLive } from "@/lib/env";
import { InstallPrompt } from "@/components/install-prompt";
import { LiveStartForm, LiveStatusBadge } from "@/components/live-bay";
import { CarCharging } from "@/components/art";
import { DemoBanner } from "@/components/demo-banner";
import { Card } from "@/components/ui";

/**
 * QR landing, and the first screen every guest sees.
 *
 * The sticker on the charger encodes /c/<charge point id>, so the phone's own
 * camera opens this page and the app never asks for camera permission.
 *
 * The page does three jobs in order: says what it costs, says how to charge
 * (including that payment comes after), and takes the guest's details. The
 * price and the "pay after" step are both stated before the form, so nobody
 * reaches the bill surprised.
 */

const STEPS = [
  { title: "Plug in", body: "Connect the charging cable to your car." },
  { title: "Fill in & start", body: "Enter your name and phone number below, then tap Start charging." },
  { title: "Charge", body: "Watch SOC, power and kWh live. Charging stops when your car is full, or tap Stop." },
  { title: "Pay after charging", body: "You will see the total amount. Pay the owner by DuitNow QR shown on screen." },
];

export default async function QrLandingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const charger = await getBay(id);
  if (!charger) notFound();

  // This phone is already charging here: take it straight back to the charge
  // rather than offering a second start.
  const device = await currentDeviceHash();
  if (device) {
    const [mine] = await db
      .select({ ref: chargeSessions.transactionRef })
      .from(chargeSessions)
      .where(
        and(
          eq(chargeSessions.deviceTokenHash, device),
          eq(chargeSessions.chargerId, charger.id),
          eq(chargeSessions.status, "active"),
        ),
      )
      .limit(1);
    if (mine) redirect(`/session/${encodeURIComponent(mine.ref)}`);
  }

  const [site, defaults] = await Promise.all([getSettings(), lastDetails()]);
  const initial = { status: charger.status, startable: canStart(charger.status) };

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-14 pt-8">
      <div className="rise text-center">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-[var(--color-volt)]">
          {site.siteName}
        </p>
        <h1 className="mt-2 text-[2.25rem] font-bold leading-[1.05] tracking-[-0.035em] text-[var(--color-ink)]">
          {charger.name}
        </h1>
        {charger.location ? (
          <p className="mt-1.5 text-[0.875rem] text-[var(--color-ink-muted)]">{charger.location}</p>
        ) : null}
        <div className="mt-4 flex justify-center">
          <LiveStatusBadge id={charger.id} initial={initial} />
        </div>
      </div>

      {!isPlagsiniLive() ? <DemoBanner /> : null}

      <CarCharging className="rise mx-auto mt-2 w-full max-w-[260px]" />

      {/* The price, big, before anything else is asked of the guest. */}
      <Card index={1} className="mt-2 flex items-center justify-between px-5 py-4">
        <div>
          <div className="text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
            Rate
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="tnum text-[1.75rem] font-bold leading-none text-[var(--color-ink)]">
              {rm(charger.ratePerKwh)}
            </span>
            <span className="text-[0.8125rem] text-[var(--color-ink-muted)]">/ kWh</span>
          </div>
        </div>
        <div className="text-right text-[0.75rem] leading-[1.5] text-[var(--color-ink-muted)]">
          {charger.connectorType !== "—" ? <div>{charger.connectorType}</div> : null}
          {charger.maxPowerKw ? <div>Up to {charger.maxPowerKw} kW</div> : null}
        </div>
      </Card>

      <Card index={2} className="mt-4 px-5 py-5">
        <h2 className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
          How to charge
        </h2>
        <ol className="mt-4 space-y-4">
          {STEPS.map((s, i) => {
            const pay = i === STEPS.length - 1;
            return (
              <li key={s.title} className="flex gap-3.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-bold ${
                    pay ? "bg-[#fbf1d9] text-[#956400]" : "bg-[#e3f8ee] text-[#0e8a5f]"
                  }`}
                >
                  {i + 1}
                </span>
                <div>
                  <div className="text-[0.9375rem] font-semibold text-[var(--color-ink)]">{s.title}</div>
                  <div className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-muted)]">
                    {s.body}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      <Card index={3} className="mt-4 px-5 py-5">
        <h2 className="mb-4 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">
          Your details
        </h2>
        <LiveStartForm
          id={charger.id}
          initial={initial}
          ratePerKwh={charger.ratePerKwh}
          defaults={defaults}
        />
      </Card>

      <p className="mt-6 text-center text-[0.75rem] text-[var(--color-ink-muted)]">
        Powered by <span className="font-semibold text-[var(--color-ink-soft)]">PlagSini</span>
      </p>

      <InstallPrompt />
    </main>
  );
}
