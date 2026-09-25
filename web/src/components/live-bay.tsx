"use client";

import { useEffect, useState } from "react";
import type { ChargerStatus } from "@/lib/data";
import { StatusBadge } from "@/components/ui";
import { StartChargeButton } from "@/components/charge-buttons";

/**
 * A bay's status, kept live while someone is looking at it.
 *
 * The start button unlocks only once the cable is in, so the page has to
 * notice the cable going in. Without this the person standing at the charger
 * plugs in and watches a button that stays grey until they think to refresh.
 *
 * One poller per bay is shared by everything on the page that shows its
 * status, so the badge and the button do not each ask separately. It pauses
 * while the tab is hidden: a phone in a pocket has no reason to keep asking.
 */

type Snap = { status: ChargerStatus; startable: boolean };

/**
 * Why the button is not available, and what to do about it.
 *
 * The two that matter are finishing and suspended. A charge that has ended
 * with the cable still in the car leaves the connector in one of those, and
 * the charger will not accept a new start until the cable has been out and
 * back in. Without saying so the app shows a dead button after a charge, and
 * the obvious reading is that the app is broken rather than that the cable
 * needs a moment's attention.
 */
const NOT_STARTABLE: Record<ChargerStatus, string> = {
  available: "Plug the cable into your car. Start unlocks as soon as the charger detects it.",
  preparing: "Cable detected. One moment.",
  charging: "A charge is already running on this bay.",
  finishing:
    "That charge has finished. Unplug the cable and plug it in again to start another one.",
  suspended:
    "Charging is paused. If you have finished, unplug the cable and plug it in again to start a new charge.",
  reserved: "This bay is reserved.",
  offline: "This bay is not reachable right now. Try another bay, or check back shortly.",
  fault: "This bay has a fault. Please use another bay.",
};

const POLL_MS = 3_000;

type Entry = {
  snap: Snap;
  subs: Set<(s: Snap) => void>;
  timer: ReturnType<typeof setInterval> | null;
};

const entries = new Map<string, Entry>();

function subscribe(id: string, initial: Snap, fn: (s: Snap) => void): () => void {
  let entry = entries.get(id);
  if (!entry) {
    entry = { snap: initial, subs: new Set(), timer: null };
    entries.set(id, entry);
  }
  entry.subs.add(fn);
  fn(entry.snap);

  if (!entry.timer) {
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/bay/${encodeURIComponent(id)}`, { cache: "no-store" });
        if (!res.ok) return;
        const next = (await res.json()) as Snap;
        const current = entries.get(id);
        if (!current) return;
        if (next.status !== current.snap.status || next.startable !== current.snap.startable) {
          current.snap = next;
          current.subs.forEach((f) => f(next));
        }
      } catch {
        // A missed poll changes nothing; the next one will try again.
      }
    };
    entry.timer = setInterval(tick, POLL_MS);
  }

  const mine = entry;
  return () => {
    mine.subs.delete(fn);
    if (mine.subs.size === 0) {
      if (mine.timer) clearInterval(mine.timer);
      entries.delete(id);
    }
  };
}

/** Shared by the bay list, the bay page and the QR landing page. */
export function useBayStatus(id: string, initial: Snap): Snap {
  const [snap, setSnap] = useState(initial);
  // Subscribing once per bay id; the initial snapshot only seeds a fresh store.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => subscribe(id, initial, setSnap), [id]);
  return snap;
}

export function LiveStatusBadge({ id, initial }: { id: string; initial: Snap }) {
  const { status } = useBayStatus(id, initial);
  return <StatusBadge status={status} />;
}

export function LiveStartButton({
  id,
  initial,
  signedIn = true,
  autoStart = false,
  unavailableLabel = "Unavailable",
}: {
  id: string;
  initial: Snap;
  /** False on the QR page before sign-in, where start leads to the sign-in form. */
  signedIn?: boolean;
  autoStart?: boolean;
  unavailableLabel?: string;
}) {
  const { status, startable } = useBayStatus(id, initial);

  const label = status === "available" ? "Plug in the cable to start" : unavailableLabel;

  const hint = startable
    ? status === "preparing"
      ? signedIn
        ? "Cable detected. Tap start when you are ready."
        : "Cable detected. You will be asked to sign in next."
      : "Ready to start."
    : NOT_STARTABLE[status];

  return (
    <div className="space-y-3">
      <StartChargeButton
        chargerId={id}
        disabled={!startable}
        disabledLabel={label}
        // Only ever from the first render. If the cable came out while they
        // were signing in, a charge must not start by itself later when it
        // goes back in.
        autoStart={autoStart && initial.startable}
      />
      <p className="text-center text-[0.75rem] leading-[1.5] text-[var(--color-ink-muted)]" aria-live="polite">
        {hint}
      </p>
    </div>
  );
}
