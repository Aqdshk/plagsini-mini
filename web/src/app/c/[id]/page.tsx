import { notFound } from "next/navigation";
import { canStart, getBay } from "@/lib/chargers";
import { InstallPrompt } from "@/components/install-prompt";
import { LiveStartButton, LiveStatusBadge } from "@/components/live-bay";
import { CarCharging } from "@/components/art";
import { Card } from "@/components/ui";
import { getCurrentStaff } from "@/lib/auth";

/**
 * QR landing, and the first screen most people ever see.
 *
 * The sticker on each bay encodes /c/<charge point id>, so the phone's own
 * camera opens this page. Scanning is done by the camera app, not by us, so the
 * PWA never has to ask for camera permission.
 *
 * Start is offered whether or not the visitor is signed in. Someone standing at
 * a bay with a cable in their hand should not meet a password field before they
 * have seen what this is; the sign-in step comes after they press start, and
 * they are returned here to finish. `?start=1` marks that return trip.
 */
export default async function QrLandingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ start?: string }>;
}) {
  const { id } = await params;
  const { start } = await searchParams;
  const me = await getCurrentStaff();

  const charger = await getBay(id);
  if (!charger) notFound();

  // Ready means the cable is in: the charger reports Preparing the moment it
  // detects one, and a start without it would be accepted and then time out.
  const ready = canStart(charger.status);
  const initial = { status: charger.status, startable: ready };
  // Only resume automatically for someone who has just signed in off the back
  // of pressing start. Never for a fresh scan.
  const autoStart = start === "1" && Boolean(me) && ready;

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-14 pt-8">
      <div className="rise text-center">
        <p className="font-[family-name:var(--font-geist-mono)] text-[0.75rem] uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
          {charger.id}
        </p>
        <h1 className="mt-2 text-[2.5rem] font-bold leading-[1.05] tracking-[-0.035em] text-[var(--color-ink)]">
          {charger.name}
        </h1>
        <p className="mt-2 text-[0.875rem] text-[var(--color-ink-muted)]">{charger.location}</p>
        <div className="mt-4 flex justify-center">
          <LiveStatusBadge id={charger.id} initial={initial} />
        </div>
      </div>

      <CarCharging className="rise mx-auto mt-2 w-full max-w-[300px]" />

      <Card index={1} className="mt-4 divide-y divide-[var(--color-line)]">
        {[
          { label: "Connector", value: charger.connectorType },
          { label: "Max power", value: `${charger.maxPowerKw} kW` },
        ].map((row) => (
          <div key={row.label} className="flex items-center justify-between px-5 py-4">
            <span className="text-[0.8125rem] text-[var(--color-ink-muted)]">{row.label}</span>
            <span className="font-[family-name:var(--font-geist-mono)] text-[0.875rem] text-[var(--color-ink)]">
              {row.value}
            </span>
          </div>
        ))}
      </Card>

      <div className="rise mt-8" style={{ "--index": 2 } as React.CSSProperties}>
        <LiveStartButton
          id={charger.id}
          initial={initial}
          signedIn={Boolean(me)}
          autoStart={autoStart}
          unavailableLabel="Bay unavailable"
        />
      </div>

      <InstallPrompt />
    </main>
  );
}
