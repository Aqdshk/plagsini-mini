import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { canStart, getBay } from "@/lib/chargers";
import { currentDeviceHash, lastDetails, reclaimableOn } from "@/lib/guest";
import { activeOn } from "@/lib/history";
import { guestAllowed, hasOwner, roleOn } from "@/lib/membership";
import { getCurrentUser } from "@/lib/users";
import { PairPrompt } from "@/components/account-forms";
import { getSettings } from "@/lib/settings";
import { rm } from "@/lib/money";
import { isPlagsiniLive } from "@/lib/env";
import { InstallPrompt } from "@/components/install-prompt";
import { LiveStartForm, LiveStatusBadge } from "@/components/live-bay";
import { ResumeChargeForm } from "@/components/charge-buttons";
import { DemoBanner } from "@/components/demo-banner";
import { BrandBar, Card, SectionLabel } from "@/components/ui";
import { PAYMENT_ENABLED } from "@/lib/payment";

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

const STEPS: { title: string; body: string; icon: string; pay?: boolean }[] = [
  {
    title: "Plug in",
    body: "Connect the charging cable to your car.",
    icon: "M7 3v4M11 3v4M5 7h8v3a4 4 0 0 1-8 0V7ZM9 14v3a3 3 0 0 0 3 3h2a3 3 0 0 0 3-3V9",
  },
  {
    title: "Fill in & start",
    body: "Enter your name and phone number below, then tap Start charging.",
    icon: "M4 20h4L18.5 9.5a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4",
  },
  {
    title: "Charge",
    body: "Watch SOC, current, kWh and power live. It stops when your car is full, or when you tap Stop.",
    icon: "M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z",
  },
  {
    title: "Pay after charging",
    body: "You will see the total amount, then pay the owner by DuitNow QR shown on screen.",
    icon: "M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2M3 7v10a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-3M3 7h16a1 1 0 0 1 1 1v3M20 11h-4a2 2 0 0 0 0 4h4v-4Z",
    pay: true,
  },
];

function StepIcon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d={d} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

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

  const user = await getCurrentUser();
  const role = user ? await roleOn(charger.id, user.id) : null;

  // Paired to this charger: whoever started the charge running on it, show it.
  if (role) {
    const running = await activeOn(charger.id);
    if (running) redirect(`/session/${encodeURIComponent(running.transactionRef)}`);
  }
  const [owned, guestOk] = await Promise.all([hasOwner(charger.id), guestAllowed(charger.id)]);
  const canGuest = !role && guestOk;

  const [site, lastUsed, recent] = await Promise.all([
    getSettings(),
    lastDetails(),
    canGuest ? reclaimableOn(charger.id) : null,
  ]);
  // Someone signed in but not paired starts as a guest, with their details filled in.
  const defaults = user ? { name: user.username, phone: user.phone, plate: user.plate } : lastUsed;
  // Someone else's charge, or this guest's own on a browser that lost them.
  // Offer the way back; the phone number decides which it is.
  const reclaimable = recent && recent.deviceTokenHash !== device ? recent : null;
  const initial = { status: charger.status, startable: canStart(charger.status) };

  const steps = (PAYMENT_ENABLED ? STEPS : STEPS.filter((s) => !s.pay)).map((s) =>
    role && s.title === "Fill in & start" ? { ...s, title: "Start", body: "Tap Start charging below." } : s,
  );

  return (
    <main className="app-panel mx-auto max-w-lg px-5 pb-16 pt-6">
      <Link
        href="/"
        className="neu-sm neu-press rise mb-5 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[0.8125rem] font-semibold text-[var(--color-ink-soft)]"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        All chargers
      </Link>
      <BrandBar siteName={site.siteName} right={<LiveStatusBadge id={charger.id} initial={initial} />} />

      {!isPlagsiniLive() ? <DemoBanner /> : null}

      {/* Hero: which charger, and what it costs, before anything is asked. */}
      <section
        className="neu-lg rise relative mt-6 rounded-[32px] px-6 pb-6 pt-6"
        style={{ "--index": 1 } as React.CSSProperties}
      >
        <p className="text-[0.75rem] font-semibold text-[var(--color-volt-deep)]">You are at</p>
        <h1 className="mt-0.5 text-[2rem] font-extrabold leading-[1.05] tracking-[-0.03em] text-[var(--color-ink)]">
          {charger.name}
        </h1>
        {charger.location ? (
          <p className="mt-1 text-[0.875rem] text-[var(--color-ink-soft)]">{charger.location}</p>
        ) : null}

        <div className="-mx-2 mt-3 rounded-[24px] bg-[radial-gradient(ellipse_at_55%_60%,var(--color-volt-soft),transparent_70%)]">
          <Image src="/brand/art-plug.webp" alt="" width={1080} height={540} priority className="h-auto w-full" />
        </div>

        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="neu-inset shrink-0 rounded-[22px] px-4 py-3">
            <div className="text-[0.625rem] font-bold uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
              Price
            </div>
            <div className="mt-0.5 flex items-baseline gap-1 whitespace-nowrap">
              <span className="tnum text-[1.75rem] font-extrabold leading-none tracking-[-0.02em] text-[var(--color-volt-deep)]">
                {rm(charger.ratePerKwh)}
              </span>
              <span className="text-[0.8125rem] font-semibold text-[var(--color-ink-muted)]">/kWh</span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {[charger.connectorType !== "—" ? charger.connectorType : null, charger.maxPowerKw ? `Up to ${charger.maxPowerKw} kW` : null, PAYMENT_ENABLED ? "Pay after charging" : null]
            .filter(Boolean)
            .map((chip) => (
              <span
                key={chip}
                className="neu-sm rounded-full px-3.5 py-1.5 text-[0.75rem] font-semibold text-[var(--color-ink-soft)]"
              >
                {chip}
              </span>
            ))}
        </div>
      </section>

      {/* How to charge, as a timeline. The last step, paying, is set apart in
          amber so nobody reaches the bill surprised. */}
      <Card index={2} className="mt-7 px-5 py-6">
        <SectionLabel>How to charge</SectionLabel>
        <ol className="mt-4">
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex gap-4 pb-5 last:pb-0">
              {i < steps.length - 1 ? (
                <span aria-hidden className="neu-inset-sm absolute left-[18px] top-12 bottom-1 w-[4px] rounded-full" />
              ) : null}
              <span
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  s.pay ? "neu-accent" : "neu-sm text-[var(--color-volt-deep)]"
                }`}
              >
                <StepIcon d={s.icon} />
              </span>
              <div className={`min-w-0 pt-1 ${s.pay ? "neu-inset -mt-1 rounded-[16px] px-3.5 py-2.5" : ""}`}>
                <div className="text-[0.9375rem] font-bold text-[var(--color-ink)]">
                  <span className="mr-1.5 text-[var(--color-ink-muted)]">{i + 1}.</span>
                  {s.title}
                </div>
                <div className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">{s.body}</div>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {reclaimable ? (
        <Card index={3} className="mt-7 px-5 py-6">
          <SectionLabel className="mb-2">
            {reclaimable.status === "active" ? "Already charging here?" : "Charged here recently?"}
          </SectionLabel>
          <p className="mb-4 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">
            {reclaimable.status === "active"
              ? "If you closed the page or switched browsers, you can get back to your charge with the phone number you started it with."
              : "If you closed the page before paying, you can get your bill back with the phone number you started with."}
          </p>
          <ResumeChargeForm chargerId={charger.id} running={reclaimable.status === "active"} />
        </Card>
      ) : null}

      {role || canGuest ? (
        <Card index={4} className="mt-7 px-5 py-6">
          <SectionLabel className="mb-4">{role ? "Charging as" : "Your details"}</SectionLabel>
          <LiveStartForm
            id={charger.id}
            initial={initial}
            ratePerKwh={charger.ratePerKwh}
            defaults={defaults}
            member={role && user ? { username: user.username, plate: user.plate } : undefined}
          />
        </Card>
      ) : (
        <Card index={4} className="mt-7 px-5 py-6 text-center">
          <h2 className="text-[1.125rem] font-bold text-[var(--color-ink)]">Private charger</h2>
          <p className="mt-2 text-[0.875rem] leading-[1.6] text-[var(--color-ink-soft)]">
            This charger belongs to another account. Ask its owner to share it with your username, or to allow guests.
          </p>
          {!user ? (
            <Link href={`/login?next=${encodeURIComponent(`/c/${charger.id}`)}`} className="mt-4 inline-block text-[0.875rem] font-bold text-[var(--color-volt-deep)]">
              Sign in
            </Link>
          ) : null}
        </Card>
      )}

      {!owned ? (
        <Card index={5} className="mt-7 px-5 py-6">
          <SectionLabel className="mb-2">Is this your charger?</SectionLabel>
          <p className="mb-4 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">
            Pair it to your account to start it without filling in details, set your own price per kWh, and choose who can use it.
          </p>
          <PairPrompt chargerId={charger.id} signedIn={Boolean(user)} />
        </Card>
      ) : null}

      <p className="mt-8 text-center text-[0.75rem] text-[var(--color-ink-muted)]">
        Powered by <span className="font-bold text-[var(--color-ink-soft)]">PlagSini</span>
      </p>

      <InstallPrompt />
    </main>
  );
}
