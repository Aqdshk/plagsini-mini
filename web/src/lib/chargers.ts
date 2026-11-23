import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chargeSessions, chargers as chargersTable } from "@/db/schema";
import { isPlagsiniLive } from "@/lib/env";
import { listChargers as listFromPlatform, PlagSiniError } from "@/lib/plagsini";
import type { ChargerStatus } from "@/lib/data";
import { closeStaleSessions } from "@/lib/session-hygiene";

/**
 * Bays, with their live status attached.
 *
 * Configuration comes from our database; status is worked out at read time and
 * never stored. A stored status is wrong the moment a charger drops off the
 * network, and a bay wrongly shown as free sends someone walking to it for
 * nothing.
 *
 * Two sources of truth for status, in order:
 *   1. PlagSini, once a partner key exists. It knows whether the charger is
 *      actually connected, which we cannot see any other way.
 *   2. Our own session table, when no key is configured. That still catches
 *      "someone is charging here", which is the case that matters most.
 */

/**
 * The platform's charger list, cached for a few seconds.
 *
 * Every page view, every live-session poll and now every bay page's status
 * poll asks for this, and each one used to cost a request to PlagSini. Under
 * the partner rate limit that was the ceiling on how many people could have a
 * screen open at once. Four seconds is short enough that a cable going in
 * still shows up almost immediately, and concurrent callers share one
 * in-flight request instead of each firing their own. Failures are not
 * cached, so an outage is retried on the next call.
 */
const PLATFORM_TTL_MS = 4_000;
let platformCache: { at: number; value: Awaited<ReturnType<typeof listFromPlatform>> } | null = null;
let platformInFlight: Promise<Awaited<ReturnType<typeof listFromPlatform>>> | null = null;

async function platformChargers() {
  if (platformCache && Date.now() - platformCache.at < PLATFORM_TTL_MS) return platformCache.value;
  if (platformInFlight) return platformInFlight;
  platformInFlight = listFromPlatform()
    .then((value) => {
      platformCache = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      platformInFlight = null;
    });
  return platformInFlight;
}

/** What the platform last heard from one charger, before any mapping for display. */
export type ChargerLink = {
  online: boolean;
  maintenance: boolean;
  /** Raw OCPP connector status, lowercased with separators removed: "suspendedevse". */
  availability: string;
};

/**
 * Every charger's link state, keyed by charge point id, or null when the
 * platform cannot be reached.
 *
 * The bay list maps these straight to display statuses and then overrides a
 * bay with a running session to "charging", which is right for the list and
 * useless for the session watcher: the watcher needs to know that a bay with
 * a running session has in fact gone offline, or is paused, and needs to tell
 * a car pausing (SuspendedEV) from the charger pausing (SuspendedEVSE).
 */
export async function chargerLinks(): Promise<Map<string, ChargerLink> | null> {
  if (!isPlagsiniLive()) return null;
  try {
    const res = await platformChargers();
    return new Map(
      res.chargers.map((c) => [
        c.charger_id,
        {
          online: c.status === "online",
          maintenance: c.maintenance_mode,
          availability: (c.availability ?? "").toLowerCase().replace(/[\s_-]/g, ""),
        },
      ]),
    );
  } catch (e) {
    if (e instanceof PlagSiniError) return null;
    throw e;
  }
}

/**
 * Who has paused a running charge, if anyone.
 *
 * "ev": the charger is offering power and the car is taking none
 * (SuspendedEV). That is a full battery, a charge limit set in the car, or a
 * car that never woke up. "evse": the charger itself is holding back
 * (SuspendedEVSE). Null while power is flowing, or when the platform cannot
 * be asked.
 */
export type ChargePause = "ev" | "evse" | null;

export async function chargePause(chargePointId: string): Promise<ChargePause> {
  const link = (await chargerLinks())?.get(chargePointId);
  if (!link?.online) return null;
  if (link.availability === "suspendedev") return "ev";
  if (link.availability === "suspendedevse") return "evse";
  return null;
}

/**
 * Whether a charge can be started on a bay right now.
 *
 * Only once the cable is in, which OCPP reports as Preparing. A remote start
 * on an Available charger is accepted by most units and then times out
 * waiting for a car, leaving a session that never delivered anything.
 *
 * Every charger on this fleet was checked to report Preparing on plug-in
 * before this rule was made strict. A future charger that never reports it
 * would never be startable, which is loud, rather than silently timing out.
 *
 * In simulation there is no cable and no Preparing, so Available is allowed,
 * or the demo could never be started at all.
 */
export function canStart(status: ChargerStatus): boolean {
  if (status === "preparing") return true;
  return !isPlagsiniLive() && status === "available";
}

export type BayView = {
  id: string;            // chargePointId, the identifier used everywhere else
  name: string;
  location: string;
  connectorType: string;
  maxPowerKw: number;
  /** RM per kWh a guest pays on this bay. */
  ratePerKwh: number;
  /** Whether unpaired people may charge here once it has an owner. */
  guestCharging: boolean;
  status: ChargerStatus;
};

/**
 * OCPP connector status to what a guest needs to know.
 *
 * Compared case-insensitively because chargers are inconsistent about it:
 * OCPP 1.6 defines "SuspendedEVSE", and firmware in the field sends that,
 * "suspendedevse" and occasionally "SuspendedEvse".
 *
 * Anything unrecognised becomes "offline" rather than "available", because the
 * failure directions are not symmetric. A bay wrongly shown busy sends someone
 * to another bay; a bay wrongly shown free sends them on a walk for nothing.
 */
function fromOcppStatus(availability: string | null | undefined): ChargerStatus {
  switch ((availability ?? "").toLowerCase().replace(/[\s_-]/g, "")) {
    case "available":
      return "available";
    case "preparing":
      return "preparing";
    case "charging":
      return "charging";
    case "suspendedev":
    case "suspendedevse":
      return "suspended";
    case "finishing":
      return "finishing";
    case "reserved":
      return "reserved";
    case "faulted":
      return "fault";
    case "unavailable":
    default:
      return "offline";
  }
}

export async function listBays(): Promise<BayView[]> {
  const rows = await db
    .select()
    .from(chargersTable)
    .where(eq(chargersTable.active, true))
    .orderBy(asc(chargersTable.sortOrder), asc(chargersTable.name));

  if (rows.length === 0) return [];

  // An abandoned session would otherwise hold its bay as busy indefinitely.
  await closeStaleSessions();

  // Bays with a session running on our side, whatever the platform says.
  const busy = new Set(
    (
      await db
        .select({ chargerId: chargeSessions.chargerId })
        .from(chargeSessions)
        .where(eq(chargeSessions.status, "active"))
    ).map((r) => r.chargerId),
  );

  let platform: Map<string, ChargerStatus> | null = null;
  if (isPlagsiniLive()) {
    try {
      const res = await platformChargers();
      platform = new Map(
        res.chargers.map((c) => {
          // maintenance_mode and the websocket link are checked first: an
          // operator taking a bay out of service, or a charger that has dropped
          // off the network, outrank whatever the gun last reported.
          if (c.maintenance_mode) return [c.charger_id, "fault" as ChargerStatus];
          if (c.status !== "online") return [c.charger_id, "offline" as ChargerStatus];
          return [c.charger_id, fromOcppStatus(c.availability)];
        }),
      );
    } catch (e) {
      // Platform unreachable. Fall through to our own view rather than
      // showing every bay as broken because one API call timed out.
      if (!(e instanceof PlagSiniError)) throw e;
    }
  }

  return rows.map((c) => {
    let status: ChargerStatus =
      platform?.get(c.chargePointId) ?? (platform ? "offline" : "available");
    if (busy.has(c.chargePointId)) status = "charging";
    return {
      id: c.chargePointId,
      name: c.name,
      location: c.location ?? "",
      connectorType: c.connectorType ?? "—",
      maxPowerKw: c.maxPowerKw ?? 0,
      ratePerKwh: c.ratePerKwh,
      guestCharging: c.guestCharging,
      status,
    };
  });
}

export async function getBay(chargePointId: string): Promise<BayView | null> {
  const bays = await listBays();
  return bays.find((b) => b.id === chargePointId.toUpperCase()) ?? null;
}

/** Every bay including retired ones, for the admin screen. */
export async function listBaysForAdmin() {
  return db
    .select()
    .from(chargersTable)
    .orderBy(asc(chargersTable.sortOrder), asc(chargersTable.name));
}

/**
 * Chargers the partner key may drive that are not registered here yet.
 *
 * The admin screen used to ask for the charge point id as free text, which
 * assumed the person filling the form knows an identifier that only exists
 * inside PlagSini. An owner has no way to know it, has to ask C Zero for the
 * list, and a single typo produces a bay that looks correct,
 * prints a correct-looking QR code, and fails only when somebody is standing
 * at the charger holding a cable.
 *
 * The platform already knows the answer, scoped to this tenant by the key
 * itself, so the screen offers that list instead of asking someone to
 * transcribe it.
 *
 * Returns null, not an empty array, when there is no key or the platform
 * cannot be reached. The caller needs to tell "nothing left to add" apart from
 * "cannot ask right now", because only one of those should hide the free-text
 * fallback.
 */
export async function listAddableChargers(): Promise<
  { chargePointId: string; name: string | null; location: string | null;
    connectorType: string | null; maxPowerKw: number | null }[] | null
> {
  if (!isPlagsiniLive()) return null;

  let platform;
  try {
    platform = await platformChargers();
  } catch (e) {
    if (e instanceof PlagSiniError) return null;
    throw e;
  }

  const taken = new Set(
    (await db.select({ id: chargersTable.chargePointId }).from(chargersTable)).map(
      (r) => r.id,
    ),
  );

  return platform.chargers
    .filter((c) => !taken.has(c.charger_id))
    .map((c) => ({
      chargePointId: c.charger_id,
      name: c.name,
      location: c.location,
      connectorType: c.connector_type,
      maxPowerKw: c.max_power_kw,
    }));
}

/** Whether the platform lists this charge point under our tenant. */
export async function platformKnows(chargePointId: string): Promise<boolean | null> {
  if (!isPlagsiniLive()) return null;
  try {
    const platform = await platformChargers();
    return platform.chargers.some((c) => c.charger_id === chargePointId);
  } catch (e) {
    // Unreachable is not the same as "does not exist". Saying no here would
    // block an administrator from adding a bay because of a timeout.
    if (e instanceof PlagSiniError) return null;
    throw e;
  }
}
