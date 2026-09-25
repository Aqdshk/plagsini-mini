import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions } from "@/db/schema";
import { isPlagsiniLive } from "@/lib/env";
import { getSession } from "@/lib/plagsini";
import { isOurSession, readLive } from "@/lib/charging";
import { sendToStaff } from "@/lib/push";
import { chargerLinks, type ChargerLink } from "@/lib/chargers";
import type { ChargeSession } from "@/db/schema";

/**
 * Noticing that a charge has ended, without anyone watching.
 *
 * Everywhere else in this app, a session's state is discovered because someone
 * asked: the live screen polls while it is open, and the hygiene sweep runs
 * when a read would otherwise be misled. That is enough to render a screen and
 * not enough to send a notification, because the whole point of the
 * notification is that nobody is looking. Plug in, lock the phone, walk to the
 * office, and there is no browser left to poll.
 *
 * So this is the one part of the system that runs on its own clock. It asks
 * PlagSini about each open session, and when one has finished it closes the
 * row and tells the driver.
 *
 * Two things it deliberately does not do:
 *
 *   - It does not replace `closeStaleSessions`. That handles sessions PlagSini
 *     has forgotten or never knew about; this handles the ones it answers for.
 *   - It does not assume it is alone. The claim below is written so that a
 *     second instance of the app cannot send a second notification about the
 *     same session, because the day someone runs two containers is not the day
 *     anyone will remember this file.
 */

/** How often to ask. Low enough to feel prompt, high enough to be unnoticed. */
const DEFAULT_INTERVAL_MS = 30_000;

/** Simulated sessions are declared finished at this state of charge. */
const DEMO_FINISH_SOC = 95;

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

type Finished = {
  finished: boolean;
  energyKwh: number | null;
  soc: number | null;
  peakKw: number | null;
  /** Power right now, to tell a charge that is flowing from one still waiting. */
  powerKw: number | null;
  stopReason: string | null;
};

/**
 * Ask the platform whether one session is over.
 *
 * PlagSini moves a session through active -> stopping -> completed, and sets
 * stop_time when the charger reports the transaction closed. Either signal is
 * accepted: a status we have not seen before must never be read as "finished",
 * but a stop_time is unambiguous whatever the status string says.
 */
async function checkRemote(transactionRef: string, startedAt: Date): Promise<Finished | null> {
  try {
    const res = await getSession(transactionRef);
    const t = res.transaction as Record<string, unknown>;
    // Same key correction as readLive: the payload names this
    // `charging_session`. Reading `session` here meant the watcher saw an
    // empty object, never found a stop_time, and so would never have noticed a
    // charge ending or sent the notification it exists to send.
    const s = (t.charging_session ?? t.session ?? {}) as Record<string, unknown>;

    // The platform has been seen answering with a different session on the
    // same charger, already finished. Believing it ends a live charge.
    if (!isOurSession(s.start_time, startedAt)) {
      console.warn(
        `[watcher] ${transactionRef}: platform described a session starting ${String(
          s.start_time,
        )}, which is not ours; ignoring this poll`,
      );
      return null;
    }

    const status = typeof s.status === "string" ? s.status.toLowerCase() : null;
    const stopTime = s.stop_time;
    const num = (v: unknown) => (typeof v === "number" ? v : null);

    const finished = status === "completed" || Boolean(stopTime);

    return {
      finished,
      energyKwh: num(s.energy_consumed_kwh),
      soc: num(s.soc),
      peakKw: num(s.peak_power_kw) ?? num(s.power_kw),
      powerKw: num(s.power_kw),
      stopReason: typeof s.stop_reason === "string" ? s.stop_reason : null,
    };
  } catch {
    // Unreachable platform is not a finished session. Staying silent here costs
    // a late notification; guessing would close a live session out from under
    // someone still charging.
    return null;
  }
}

/** The same question for a simulated session, where nothing external ends it. */
async function checkSimulated(
  transactionRef: string,
  startedAt: Date,
  chargerId: string,
): Promise<Finished | null> {
  const live = await readLive(transactionRef, startedAt, chargerId);
  if (!live) return null;

  const soc = live.soc ?? 0;
  return {
    finished: soc >= DEMO_FINISH_SOC,
    energyKwh: live.energyKwh,
    soc: live.soc,
    peakKw: live.powerKw,
    powerKw: live.powerKw,
    stopReason: "Simulated session reached target",
  };
}

function minutesBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60_000));
}

function describe(energyKwh: number | null, mins: number, demo: boolean): string {
  const time = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
  const energy =
    energyKwh != null ? `⚡ ${energyKwh.toFixed(1)} kWh added in ${time}` : `⏱ Charged for ${time}`;
  // Simulated figures must never be mistakable for measured ones, including on
  // a lock screen where none of the app's own demo banners are visible.
  return demo
    ? `${energy}
Simulated session, not a real charge.`
    : `${energy}
Please move your car so a colleague can charge.`;
}

/* ── While charging: started, paused, fault, offline ─────────────────────── */

type Alert = "fault" | "offline" | "paused_ev" | "paused_evse";

/**
 * How long a condition must last before the driver hears about it.
 *
 * Chargers blink. A websocket drops for one poll and reconnects; a car pauses
 * for a few seconds while it balances its cells. Alerting on the first sighting
 * would turn every blip into a notification, and people who get false alarms
 * stop reading the real ones. A fault is the exception worth being quick about.
 */
const ALERT_AFTER_MS: Record<Alert, number> = {
  fault: 60_000,
  paused_evse: 2 * 60_000,
  paused_ev: 2 * 60_000,
  offline: 5 * 60_000,
};

/**
 * A "charging started" push is only sent while it is still news. A session the
 * watcher first sees long after it began (the app was redeployed mid-charge,
 * say) gets no belated "started" message.
 */
const START_NEWS_WINDOW_MS = 15 * 60_000;

/** The problem, if any, the charger's link state shows for a running session. */
function alertFrom(link: ChargerLink | undefined): Alert | null {
  // A charger missing from the platform's list is not evidence of anything
  // about this session; say nothing rather than guess.
  if (!link) return null;
  if (!link.online) return "offline";
  if (link.maintenance || link.availability === "faulted") return "fault";
  if (link.availability === "suspendedevse") return "paused_evse";
  if (link.availability === "suspendedev") return "paused_ev";
  return null;
}

function alertMessage(kind: Alert, bay: string): { title: string; body: string } {
  switch (kind) {
    case "fault":
      return {
        title: `⚠️ Charger fault · ${bay}`,
        body: "Charging has stopped because of a fault at the charger.\nPlease check your car, or move to another bay.",
      };
    case "offline":
      return {
        title: `📡 Charger offline · ${bay}`,
        body: "We have lost contact with the charger. Your car may still be charging, but we cannot confirm it.\nWe will tell you when it is back.",
      };
    case "paused_ev":
      return {
        title: `⏸ Your car paused charging · ${bay}`,
        body: "The car has stopped drawing power. It may be full, or its own charge limit or timer has kicked in.",
      };
    case "paused_evse":
      return {
        title: `⏸ Charging paused · ${bay}`,
        body: "The charger has paused the supply. It usually resumes on its own.\nWe will tell you when it does.",
      };
  }
}

/**
 * Everything the driver should hear about a session that is still running.
 *
 * Each message is claimed with a conditional UPDATE before it is sent, the same
 * way the finished notification is, so two app instances cannot both send it.
 * Every notification for a session shares one tag, so the phone shows a single
 * line that changes as the charge goes on, not a pile of them.
 */
async function watchRunning(
  row: ChargeSession,
  result: Finished,
  link: ChargerLink | undefined,
  demo: boolean,
): Promise<void> {
  const bay = row.chargerName ?? row.chargerId;
  const tag = `session-${row.transactionRef}`;
  const url = `/session/${encodeURIComponent(row.transactionRef)}`;
  const now = Date.now();

  // Started. Only once power is actually flowing (or the connector says
  // Charging), not when the start was accepted: a remote start the car then
  // refuses is exactly the case where "started" would be a lie.
  const flowing = (result.powerKw ?? 0) > 0.05 || link?.availability === "charging";
  if (!row.startNotifiedAt && flowing && now - row.startedAt.getTime() < START_NEWS_WINDOW_MS) {
    const claimed = await db
      .update(chargeSessions)
      .set({ startNotifiedAt: new Date() })
      .where(and(eq(chargeSessions.id, row.id), isNull(chargeSessions.startNotifiedAt)))
      .returning({ id: chargeSessions.id });
    if (claimed.length > 0) {
      const kw = result.powerKw && result.powerKw > 0.05 ? ` at ${result.powerKw.toFixed(1)} kW` : "";
      await sendToStaff(row.staffId, {
        title: `⚡ Charging started · ${bay}${demo ? " (demo)" : ""}`,
        body: `Your car is charging${kw}.\nWe will let you know when it is done.`,
        url,
        tag,
        image: "/push/charging-started.jpg",
        actions: [{ action: "open", title: "View live" }],
      }).catch((err) => console.error(`[watcher] start notification failed for ${row.id}:`, err));
    }
  }

  // Link state only exists against the real platform.
  if (demo) return;

  const seen = alertFrom(link);

  // Cleared. If the driver was told about a problem, tell them it is over;
  // if they were never told, clear it quietly.
  if (!seen) {
    if (!row.alertKind) return;
    const told = row.alertNotifiedAt !== null;
    const cleared = await db
      .update(chargeSessions)
      .set({ alertKind: null, alertSince: null, alertNotifiedAt: null })
      .where(and(eq(chargeSessions.id, row.id), eq(chargeSessions.alertKind, row.alertKind)))
      .returning({ id: chargeSessions.id });
    if (told && cleared.length > 0) {
      await sendToStaff(row.staffId, {
        title: `✅ Charging resumed · ${bay}`,
        body: row.alertKind === "offline" ? "The charger is back online." : "Power is flowing again.",
        url,
        tag,
        actions: [{ action: "open", title: "View live" }],
      }).catch((err) => console.error(`[watcher] resume notification failed for ${row.id}:`, err));
    }
    return;
  }

  // New or changed condition: start its clock. A switch from one problem to
  // another (paused, then faulted) is a new episode with its own clock.
  if (seen !== row.alertKind) {
    await db
      .update(chargeSessions)
      .set({ alertKind: seen, alertSince: new Date(), alertNotifiedAt: null })
      .where(eq(chargeSessions.id, row.id));
    return;
  }

  // Same condition, not yet told, and it has lasted long enough.
  if (row.alertNotifiedAt || !row.alertSince) return;
  if (now - row.alertSince.getTime() < ALERT_AFTER_MS[seen]) return;

  const claimed = await db
    .update(chargeSessions)
    .set({ alertNotifiedAt: new Date() })
    .where(
      and(
        eq(chargeSessions.id, row.id),
        eq(chargeSessions.alertKind, seen),
        isNull(chargeSessions.alertNotifiedAt),
      ),
    )
    .returning({ id: chargeSessions.id });
  if (claimed.length === 0) return;

  await sendToStaff(row.staffId, {
    ...alertMessage(seen, bay),
    url,
    tag,
    actions: [{ action: "open", title: "View live" }],
  }).catch((err) => console.error(`[watcher] alert failed for ${row.id}:`, err));
}

/** One pass over every open session. Never throws. */
export async function sweepOnce(): Promise<number> {
  const demo = !isPlagsiniLive();

  let open;
  try {
    open = await db
      .select()
      .from(chargeSessions)
      .where(and(eq(chargeSessions.status, "active"), isNull(chargeSessions.notifiedAt)));
  } catch (err) {
    console.error("[watcher] could not read open sessions:", err);
    return 0;
  }

  if (open.length === 0) return 0;

  let notified = 0;

  // One read of every charger's link state for the whole sweep, shared by all
  // sessions. Null when simulated or unreachable.
  let links: Map<string, ChargerLink> | null = null;
  if (!demo) {
    try {
      links = await chargerLinks();
    } catch (err) {
      console.error("[watcher] could not read charger status:", err);
    }
  }

  for (const row of open) {
    let result: Finished | null;
    try {
      result = demo
        ? await checkSimulated(row.transactionRef, row.startedAt, row.chargerId)
        : await checkRemote(row.transactionRef, row.startedAt);
    } catch (err) {
      console.error(`[watcher] check failed for ${row.transactionRef}:`, err);
      continue;
    }

    if (!result) continue;

    if (!result.finished) {
      // No links map means the charger list could not be read. That is "no
      // information", not every charger having gone offline, so skip.
      if (!demo && !links) continue;
      try {
        await watchRunning(row, result, links?.get(row.chargerId), demo);
      } catch (err) {
        console.error(`[watcher] running check failed for ${row.transactionRef}:`, err);
      }
      continue;
    }

    // Claim the row before doing anything the driver can see. The condition on
    // notified_at is what makes this safe to run in more than one process: the
    // database decides who won, and the loser gets no rows back and moves on.
    let claimed;
    try {
      claimed = await db
        .update(chargeSessions)
        .set({ notifiedAt: new Date() })
        .where(and(eq(chargeSessions.id, row.id), isNull(chargeSessions.notifiedAt)))
        .returning({ id: chargeSessions.id });
    } catch (err) {
      console.error(`[watcher] could not claim session ${row.id}:`, err);
      continue;
    }

    if (claimed.length === 0) continue;

    const endedAt = new Date();
    const mins = minutesBetween(row.startedAt, endedAt);

    // Close the row with what the platform actually reported. Until now a
    // session that ended at the charger stayed "active" here until the twelve
    // hour sweep, which both blocked the driver from starting another charge
    // and showed the bay as busy to everyone else.
    try {
      await db
        .update(chargeSessions)
        .set({
          status: "completed",
          endedAt,
          durationSec: Math.round((endedAt.getTime() - row.startedAt.getTime()) / 1000),
          energyKwh: result.energyKwh,
          peakKw: result.peakKw,
          lastSoc: result.soc,
          stopReason: result.stopReason ?? "Ended at the charger",
        })
        .where(eq(chargeSessions.id, row.id));
    } catch (err) {
      console.error(`[watcher] could not close session ${row.id}:`, err);
    }

    try {
      const sent = await sendToStaff(row.staffId, {
        title: `✅ Charge complete${row.chargerName ? ` · ${row.chargerName}` : ""}${demo ? " (demo)" : ""}`,
        body: describe(result.energyKwh, mins, demo),
        url: `/session/${encodeURIComponent(row.transactionRef)}`,
        tag: `session-${row.transactionRef}`,
        image: "/push/charge-complete.jpg",
        actions: [
          { action: "open", title: "View summary" },
          { action: "dismiss", title: "Got it" },
        ],
      });
      if (sent > 0) notified += 1;
    } catch (err) {
      // The session is closed either way. A failed notification is not a
      // reason to leave the row open.
      console.error(`[watcher] notification failed for session ${row.id}:`, err);
    }
  }

  return notified;
}

/**
 * Start the background loop. Safe to call more than once; only the first call
 * does anything, which matters because a dev server re-runs this on reload.
 */
export function startSessionWatcher(): void {
  if (timer) return;

  const configured = Number(process.env.WATCHER_INTERVAL_MS);
  const interval =
    Number.isFinite(configured) && configured >= 5_000 ? configured : DEFAULT_INTERVAL_MS;

  const tick = async () => {
    // Skip rather than queue. A sweep that outlives its interval means the
    // platform is slow, and stacking more requests onto a slow platform is the
    // wrong response.
    if (running) return;
    running = true;
    try {
      await sweepOnce();
    } catch (err) {
      console.error("[watcher] sweep threw:", err);
    } finally {
      running = false;
    }
  };

  timer = setInterval(tick, interval);
  // Node keeps the process alive for pending timers; this one should never be
  // the reason a container refuses to shut down.
  timer.unref?.();

  console.log(`[watcher] started, every ${Math.round(interval / 1000)}s`);
}
