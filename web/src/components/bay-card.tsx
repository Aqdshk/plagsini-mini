"use client";

import Link from "next/link";
import { useBayStatus } from "@/components/live-bay";
import { Card, StatusBadge } from "@/components/ui";
import type { ChargerStatus } from "@/lib/data";

/**
 * One bay in the list, kept live.
 *
 * The list used to be rendered once and never touched again, and a bay that
 * finished charging while the screen was open stayed "In use" with a card that
 * did nothing when tapped. Somebody who had just unplugged watched the app
 * insist the bay was busy, and tapping it gave no answer at all, because a
 * bay that was busy at render time was not even a link.
 *
 * So the status polls (one request per bay, shared with everything else on
 * screen showing that bay), and the card is always a link. Where it leads
 * depends on what the bay is doing: a charge of your own goes to its live
 * screen, anything else to the bay itself, which can explain its own state.
 */
export function BayCard({
  bay,
  initial,
  mySessionRef,
  index,
}: {
  bay: {
    id: string;
    name: string;
    location: string;
    connectorType: string;
    maxPowerKw: number;
  };
  initial: { status: ChargerStatus; startable: boolean };
  /** Set when the signed-in person's own session is running on this bay. */
  mySessionRef?: string | null;
  index: number;
}) {
  const { status } = useBayStatus(bay.id, initial);

  const href = mySessionRef
    ? `/session/${encodeURIComponent(mySessionRef)}`
    : `/chargers/${encodeURIComponent(bay.id)}`;

  /**
   * A bay the platform cannot reach is still worth opening, but it should not
   * compete for attention with the ones that work.
   *
   * Greyed rather than merely faded. A card at 70 per cent opacity on a bright
   * panel still reads as black text, so an offline bay looked the same as a
   * free one until you found the badge.
   */
  const unreachable = status === "offline" || status === "fault";
  const title = unreachable ? "text-[var(--color-ink-muted)]" : "text-[var(--color-ink)]";
  const sub = unreachable ? "text-[var(--color-ink-muted)]/70" : "text-[var(--color-ink-muted)]";

  return (
    <Link href={href} className="block">
      <Card index={index} className={`p-5 transition ${unreachable ? "bg-white/[0.82]" : ""}`}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className={`text-[1rem] font-medium ${title}`}>{bay.name}</div>
            <div className={`mt-1 truncate text-[0.8125rem] ${sub}`}>{bay.location}</div>
          </div>
          <StatusBadge status={status} />
        </div>

        <div className="mt-4 flex items-center gap-4 border-t border-[var(--color-line)] pt-3.5">
          <span className={`font-[family-name:var(--font-geist-mono)] text-[0.75rem] ${sub}`}>
            {bay.connectorType}
          </span>
          <span className="text-[var(--color-line)]">|</span>
          <span className={`tnum font-[family-name:var(--font-geist-mono)] text-[0.75rem] ${sub}`}>
            {bay.maxPowerKw} kW max
          </span>
          <span className={`ml-auto font-[family-name:var(--font-geist-mono)] text-[0.6875rem] ${sub}`}>
            {bay.id}
          </span>
        </div>

        {mySessionRef ? (
          <p className="mt-3 text-[0.75rem] font-medium text-[#0e8a5f]">
            Your charge is running here. Tap to open it.
          </p>
        ) : null}
      </Card>
    </Link>
  );
}
