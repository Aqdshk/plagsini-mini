import Image from "next/image";
import Link from "next/link";
import { deviceSessions } from "@/lib/guest";
import { activeForUser, userSessionList } from "@/lib/history";
import { hasOwnerMap } from "@/lib/home";
import { myChargers } from "@/lib/membership";
import { getCurrentUser } from "@/lib/users";
import { TabBar } from "@/components/tab-bar";
import { canStart, listBays } from "@/lib/chargers";
import { ChargerCard } from "@/components/charger-card";
import { getSettings } from "@/lib/settings";
import { billRef, myt, rm } from "@/lib/money";
import { BrandBar, SectionLabel } from "@/components/ui";
import { PAYMENT_ENABLED } from "@/lib/payment";

/**
 * Home: the dashboard.
 *
 * Every charger at the property with its live status and price, so a guest
 * can see what is free before walking over, and tap one to open the same page
 * its QR sticker opens. Below that, this phone's own charges, so an unpaid
 * bill is one tap away. A charge in progress gets a banner at the top rather
 * than taking over the screen.
 */

const PAY: Record<string, { label: string; cls: string }> = {
  unpaid: { label: "Unpaid", cls: "text-[var(--color-pending-ink)]" },
  paid: { label: "Paid", cls: "text-[var(--color-charging-ink)]" },
  waived: { label: "No charge", cls: "text-[var(--color-idle-ink)]" },
};

export default async function HomePage() {
  const user = await getCurrentUser();
  const [site, sessions, allBays, mine, owned] = await Promise.all([
    getSettings(),
    user ? userSessionList(user.id, 20) : deviceSessions(),
    listBays(),
    user ? myChargers(user.id) : [],
    hasOwnerMap(),
  ]);
  const mineIds = new Set(mine.map((b) => b.id));
  // A private charger is listed only to the people paired to it.
  const bays = allBays.filter((b) => !mineIds.has(b.id) && (!owned.has(b.id) || b.guestCharging));

  // A running charge gets a banner rather than a redirect: the guest may have
  // come here on purpose, to look at the other chargers.
  const running = sessions.find((s) => s.status === "active") ?? (user ? await activeForUser(user.id) : null);
  const free = bays.filter((b) => canStart(b.status) || b.status === "available").length;

  const unpaid = sessions.filter((s) => s.paymentStatus === "unpaid" && s.amount !== null);
  const owed = unpaid.reduce((n, s) => n + (s.amount ?? 0), 0);

  return (
    <main className="app-panel mx-auto max-w-lg px-5 pt-6">
      <BrandBar
        siteName={site.siteName}
        right={
          user ? (
            <Link href="/account" className="neu-sm neu-press max-w-[9rem] truncate rounded-full px-4 py-2 text-[0.8125rem] font-bold text-[var(--color-ink)]">
              {user.username}
            </Link>
          ) : (
            <Link href="/login" className="neu-sm neu-press shrink-0 rounded-full px-4 py-2 text-[0.8125rem] font-bold text-[var(--color-volt-deep)]">
              Sign in
            </Link>
          )
        }
      />

      {/* The welcome: what this place is for, in the PlagSini lime. */}
      <section className="neu-lg rise relative mt-6 overflow-hidden rounded-[32px]">
        <div className="bg-[radial-gradient(ellipse_at_60%_55%,var(--color-volt-soft),transparent_70%)] px-3 pt-4">
          <Image
            src="/brand/art-start.webp"
            alt=""
            width={1080}
            height={540}
            priority
            className="h-auto w-full"
          />
        </div>
        <div className="px-6 pb-6 pt-1">
          <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-[var(--color-volt-deep)]">
            EV charging by PlagSini
          </p>
          <h1 className="mt-1 text-[1.75rem] font-extrabold leading-[1.1] tracking-[-0.03em] text-[var(--color-ink)]">
            Plug in, scan,{" "}
            <span className="rounded-[10px] bg-[var(--color-volt)] px-2 text-[var(--color-ink)]">charge.</span>
          </h1>
          <p className="mt-2 text-[0.875rem] leading-[1.5] text-[var(--color-ink-soft)]">
            Pick a free charger below, or scan the QR sticker on it.
          </p>
        </div>
      </section>

      {running ? (
        <Link
          href={`/session/${encodeURIComponent(running.transactionRef)}`}
          className="neu-accent neu-press rise mt-7 flex items-center justify-between gap-3 rounded-[24px] px-5 py-4"
          style={{ "--index": 1 } as React.CSSProperties}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-[0.12em] opacity-80">
              <span className="live-dot h-2 w-2 rounded-full bg-[var(--color-ink)]" />
              Charging now
            </div>
            <div className="truncate text-[1.0625rem] font-bold">{running.chargerName ?? running.chargerId}</div>
          </div>
          <span className="shrink-0 text-[0.875rem] font-bold">View →</span>
        </Link>
      ) : null}

      {PAYMENT_ENABLED && owed > 0 ? (
        <Link
          href={`/receipt/${encodeURIComponent(unpaid[0].transactionRef)}`}
          className="neu rise mt-7 flex items-center justify-between gap-3 rounded-[24px] px-5 py-4"
          style={{ "--index": 2 } as React.CSSProperties}
        >
          <div>
            <div className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-[var(--color-ink-muted)]">To pay</div>
            <div className="tnum font-mono text-[1.5rem] font-semibold text-[var(--color-pending-ink)]">{rm(owed)}</div>
          </div>
          <span className="neu-accent rounded-full px-4 py-2.5 text-[0.8125rem] font-bold">
            Pay now →
          </span>
        </Link>
      ) : null}

      {mine.length > 0 ? (
        <section className="mt-9">
          <SectionLabel className="px-1">Your chargers</SectionLabel>
          <div className="mt-4 space-y-4">
            {mine.map((b, i) => (
              <ChargerCard key={b.id} bay={b} index={i + 2} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-9">
        <div className="flex items-end justify-between px-1">
          <SectionLabel>{mine.length > 0 ? "Other chargers" : "Chargers"}</SectionLabel>
          {bays.length > 0 ? (
            <span className="text-[0.75rem] font-semibold text-[var(--color-ink-muted)]">
              {free} of {bays.length} free
            </span>
          ) : null}
        </div>
        {bays.length === 0 ? (
          <div className="neu-inset mt-4 rounded-[24px] px-5 py-8 text-center text-[0.875rem] text-[var(--color-ink-muted)]">
            {mine.length > 0 ? "No other chargers." : "No chargers yet."}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {bays.map((b, i) => (
              <ChargerCard key={b.id} bay={b} index={i + 2} />
            ))}
          </div>
        )}
      </section>

      {/* How to start, kept small: the list above is now the main thing. */}
      <section className="neu-inset rise mt-8 rounded-[26px] px-5 pb-5 pt-3 text-center">
        <Image
          src="/brand/art-scan.webp"
          alt=""
          width={1080}
          height={720}
          className="mx-auto h-auto w-full max-w-[260px]"
        />
        <div className="mt-1">
          <div className="text-[0.9375rem] font-bold text-[var(--color-ink)]">At the charger?</div>
          <p className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">
            Scan its QR sticker with your camera, or tap it in the list.{PAYMENT_ENABLED ? " Charge, then pay after." : null}
          </p>
        </div>
      </section>

      {sessions.length > 0 ? (
        <div className="mt-8">
          <SectionLabel className="px-1">My charges</SectionLabel>
          <div className="mt-4 space-y-4">
            {sessions.map((s) => {
              const pay = PAY[s.paymentStatus] ?? PAY.unpaid;
              return (
                <Link
                  key={s.id}
                  href={`/receipt/${encodeURIComponent(s.transactionRef)}`}
                  className="neu neu-press rise flex items-center gap-3 rounded-[24px] px-4 py-4"
                >
                  <span className="neu-inset flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--color-volt-deep)]">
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
                    {PAYMENT_ENABLED ? (
                      <span className={`neu-inset-sm rounded-full px-2.5 py-0.5 text-[0.625rem] font-bold ${pay.cls}`}>{pay.label}</span>
                    ) : null}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      <p className="mt-10 text-center text-[0.75rem] text-[var(--color-ink-muted)]">
        <Link href="/admin/login" className="underline underline-offset-4">Admin login</Link>
        {" · "}Powered by <span className="font-bold text-[var(--color-ink-soft)]">PlagSini</span>
      </p>

      <TabBar active="charge" />
    </main>
  );
}
