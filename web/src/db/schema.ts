import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * HICOM Charge schema.
 *
 * This database is the only place staff identity exists. PlagSini is handed an
 * opaque customer_id and stores none of it, which is what keeps staff personal
 * data on the HICOM side. The flip side is that if a row is missing here, no
 * report can ever be reconstructed from PlagSini later.
 */

export const staff = pgTable(
  "staff",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    /** Stored uppercase, spaces stripped, so "wxy 1234" and "WXY1234" match. */
    plate: text("plate").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** "staff" sees only their own charging; "admin" sees the whole site. */
    role: text("role").notNull().default("staff"),
    active: boolean("active").notNull().default(true),
    /**
     * Whether this person turned charging notifications on. Kept on the
     * account, not in the browser, because signing out has to stop the pushes
     * (see sign-out.tsx) while signing back in has to start them again without
     * the person finding the switch a second time.
     */
    pushOptIn: boolean("push_opt_in").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Case differences must not create a second account for the same person.
    uniqueIndex("staff_email_unique").on(t.email),
    uniqueIndex("staff_plate_unique").on(t.plate),
  ],
);

/**
 * Server-side login sessions. A random token is stored as a hash so a database
 * read alone cannot be replayed as a login, the same reasoning PlagSini applies
 * to partner API keys.
 */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: serial("id").primaryKey(),
    staffId: integer("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("auth_sessions_token_unique").on(t.tokenHash),
    index("auth_sessions_staff_idx").on(t.staffId),
  ],
);

/**
 * One row per charge, written when the session starts and completed when it
 * ends. `transactionRef` is PlagSini's handle for the same session.
 *
 * The final figures are copied here rather than fetched on demand: PlagSini
 * prunes nothing today, but a report that depends on a live call to another
 * company's API is a report that breaks the day that API is down.
 */
export const chargeSessions = pgTable(
  "charge_sessions",
  {
    id: serial("id").primaryKey(),
    transactionRef: text("transaction_ref").notNull(),
    staffId: integer("staff_id")
      .notNull()
      .references(() => staff.id),
    chargerId: text("charger_id").notNull(),
    chargerName: text("charger_name"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /** "active" until a stop is confirmed, then "completed" or "failed". */
    status: text("status").notNull().default("active"),
    durationSec: integer("duration_sec"),
    energyKwh: real("energy_kwh"),
    /** Highest power observed while charging, for the admin report. */
    peakKw: real("peak_kw"),
    /** Last state of charge seen, null when the charger never reported it. */
    lastSoc: real("last_soc"),
    stopReason: text("stop_reason"),
    /**
     * When the "charging finished" push went out. The watcher claims a row by
     * writing this in the same UPDATE that reads it, so two app instances can
     * never both notify the same person about the same session.
     */
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    /** When the "charging started" push went out, claimed the same way. */
    startNotifiedAt: timestamp("start_notified_at", { withTimezone: true }),
    /**
     * A problem the watcher is currently seeing on a running session: "fault",
     * "offline", "paused_ev" (the car stopped drawing) or "paused_evse" (the
     * charger stopped supplying). Null while charging normally.
     *
     * Kept with the time it was first seen and the time the driver was told,
     * so a condition must persist before anyone is alerted (a charger blinking
     * offline for one poll is not news), each episode alerts once, and the
     * driver is told when it clears only if they were told it started.
     */
    alertKind: text("alert_kind"),
    alertSince: timestamp("alert_since", { withTimezone: true }),
    alertNotifiedAt: timestamp("alert_notified_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("charge_sessions_ref_unique").on(t.transactionRef),
    index("charge_sessions_staff_idx").on(t.staffId),
    // The admin report filters by period, so this is the index it will use.
    index("charge_sessions_started_idx").on(t.startedAt),
    /**
     * One running charge per person, enforced by the database.
     *
     * The rule was checked in code first: read for an active session, then
     * start one. Two taps a moment apart both read nothing and both started a
     * charge, which is two bays held by one person and two rows the app then
     * cannot tell apart. A partial unique index makes the second insert fail
     * instead, and the code turns that into the same sentence the check would
     * have produced.
     */
    uniqueIndex("charge_sessions_one_active_per_staff")
      .on(t.staffId)
      .where(sql`${t.status} = 'active'`),
  ],
);

export type Staff = typeof staff.$inferSelect;
export type ChargeSession = typeof chargeSessions.$inferSelect;

/**
 * Charging bays.
 *
 * Only static configuration lives here: what the bay is called, where it is,
 * what it can deliver. Live state (available, in use, offline) is never stored,
 * because a stored status is a status that goes stale the moment a charger
 * drops off the network. It is derived at read time instead.
 *
 * `chargePointId` is the identifier PlagSini and the charger itself use, so it
 * is the join key to everything on the platform side.
 */
export const chargers = pgTable(
  "chargers",
  {
    id: serial("id").primaryKey(),
    chargePointId: text("charge_point_id").notNull(),
    name: text("name").notNull(),
    location: text("location"),
    connectorType: text("connector_type"),
    maxPowerKw: real("max_power_kw"),
    /** Retired bays are hidden from staff but kept so history still resolves. */
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("chargers_cpid_unique").on(t.chargePointId)],
);

/**
 * Web Push subscriptions, one row per browser install.
 *
 * The endpoint is the address the push service gave that specific browser, and
 * the two keys encrypt the payload so neither Google nor Apple can read what
 * we send. None of it is a secret we chose, and none of it identifies the
 * device beyond what the browser already handed out, but it is still personal
 * data: it lives here rather than in PlagSini for the same reason staff names
 * do.
 *
 * Keyed on the endpoint rather than on the person, because one member of staff
 * may install the app on a phone and a tablet and expect both to buzz. A
 * browser that resubscribes reports the same endpoint, so an upsert on it keeps
 * the table from growing a row per app launch.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    staffId: integer("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    /** Only to help an admin recognise a device in the list; never parsed. */
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /**
     * Consecutive send failures. A push service answers 404 or 410 when the
     * user has uninstalled the app, and that subscription is deleted outright.
     * This counter is for the softer failures, where retrying forever would
     * mean every future notification waits on a device that is never coming
     * back.
     */
    failureCount: integer("failure_count").notNull().default(0),
  },
  (t) => [
    // One row per browser. Resubscribing updates rather than duplicates.
    uniqueIndex("push_subscriptions_endpoint_unique").on(t.endpoint),
    index("push_subscriptions_staff_idx").on(t.staffId),
  ],
);

