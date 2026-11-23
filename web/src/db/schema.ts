import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Plagsini Mini schema.
 *
 * One deployment serves one property owner. The people charging are guests:
 * they give a name and a phone number at the charger and never make an
 * account. The only accounts are the owner's admin logins.
 *
 * PlagSini is handed an opaque customer id and stores none of the guest's
 * details, so this database is the only record of who charged and whether
 * they paid. If a row is missing here, no bill can be reconstructed later.
 */

/** Owner and anyone they trust to run the admin screens. */
export const admins = pgTable(
  "admins",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("admins_email_unique").on(t.email)],
);

/**
 * Admin login sessions. The cookie carries a random token; only its hash is
 * stored, so a database read alone cannot be replayed as a login.
 */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: serial("id").primaryKey(),
    adminId: integer("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("auth_sessions_token_unique").on(t.tokenHash),
    index("auth_sessions_admin_idx").on(t.adminId),
  ],
);

/** People who charge with an account. Guests still need none. */
export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    /** Stored lower case; what they sign in with. */
    username: text("username").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** Digits only with the leading 0. */
    phone: text("phone").notNull(),
    /** Stored uppercase with spaces stripped. */
    plate: text("plate").notNull(),
    /** An admin can switch an account off without deleting its history. */
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_username_unique").on(t.username)],
);

/** User login sessions. As with admins, only the token's hash is stored. */
export const userSessions = pgTable(
  "user_sessions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("user_sessions_token_unique").on(t.tokenHash),
    index("user_sessions_user_idx").on(t.userId),
  ],
);

/**
 * Who is paired to a charger. One owner per charger, enforced by the database
 * so two people pairing at once cannot both become owner.
 */
export const chargerMembers = pgTable(
  "charger_members",
  {
    id: serial("id").primaryKey(),
    /** The charge point id, as in chargers.charge_point_id. */
    chargerId: text("charger_id").notNull(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "owner" or "member". */
    role: text("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("charger_members_unique").on(t.chargerId, t.userId),
    uniqueIndex("charger_members_one_owner").on(t.chargerId).where(sql`${t.role} = 'owner'`),
    index("charger_members_user_idx").on(t.userId),
  ],
);

/**
 * Charging bays.
 *
 * Only static configuration lives here. Live state (available, in use,
 * offline) is derived at read time, because a stored status goes stale the
 * moment a charger drops off the network.
 *
 * `ratePerKwh` is what a guest pays per kWh on this bay, in RM. It is copied
 * onto each session when the charge starts, so changing the price later never
 * rewrites what an earlier guest was told they would pay.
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
    ratePerKwh: numeric("rate_per_kwh", { precision: 10, scale: 2, mode: "number" })
      .notNull()
      .default(0),
    /**
     * Whether people who are not paired may charge here as guests. Only
     * matters once the charger has an owner: an unowned charger is open.
     */
    guestCharging: boolean("guest_charging").notNull().default(false),
    /** Retired bays are hidden from guests but kept so history still resolves. */
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("chargers_cpid_unique").on(t.chargePointId)],
);

/**
 * One row per charge, written when the session starts and completed when it
 * ends. `transactionRef` is PlagSini's handle for the same session.
 *
 * Guests have no account, so a session belongs to the browser that started
 * it: `deviceTokenHash` is the hash of a random token kept in that browser's
 * cookie. Only that browser can watch, stop or see the bill for the charge.
 */
export const chargeSessions = pgTable(
  "charge_sessions",
  {
    id: serial("id").primaryKey(),
    transactionRef: text("transaction_ref").notNull(),
    /** The account that started it. Null for a guest, or a deleted account. */
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    deviceTokenHash: text("device_token_hash").notNull(),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    /** Optional, stored uppercase with spaces stripped. */
    plate: text("plate"),
    chargerId: text("charger_id").notNull(),
    chargerName: text("charger_name"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /** "active" until a stop is confirmed, then "completed", "failed" or "expired". */
    status: text("status").notNull().default("active"),
    durationSec: integer("duration_sec"),
    energyKwh: real("energy_kwh"),
    peakKw: real("peak_kw"),
    lastSoc: real("last_soc"),
    stopReason: text("stop_reason"),
    /**
     * When the watcher closed this row. Claimed in the same UPDATE that reads
     * it, so two app instances can never both close the same session.
     */
    closedByWatcherAt: timestamp("closed_by_watcher_at", { withTimezone: true }),

    /* ── Billing ─────────────────────────────────────────────────────────── */

    /** Price per kWh the guest agreed to at start, copied from the bay. */
    ratePerKwh: numeric("rate_per_kwh", { precision: 10, scale: 2, mode: "number" }).notNull(),
    /**
     * energyKwh x ratePerKwh, rounded to the sen, written when the session
     * closes. Null while charging, and for a session closed with no measured
     * energy, where the owner decides what is owed.
     */
    amount: numeric("amount", { precision: 10, scale: 2, mode: "number" }),
    /** "unpaid" until the owner confirms the transfer, then "paid" or "waived". */
    paymentStatus: text("payment_status").notNull().default("unpaid"),
    /** The guest tapped "I have paid". A claim for the owner to check, not proof. */
    customerPaidClaimAt: timestamp("customer_paid_claim_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paymentNote: text("payment_note"),
  },
  (t) => [
    uniqueIndex("charge_sessions_ref_unique").on(t.transactionRef),
    index("charge_sessions_device_idx").on(t.deviceTokenHash),
    index("charge_sessions_user_idx").on(t.userId),
    index("charge_sessions_started_idx").on(t.startedAt),
    index("charge_sessions_payment_idx").on(t.paymentStatus),
    /**
     * One running charge per bay, enforced by the database.
     *
     * Two guests tapping start on the same bay a moment apart would both pass a
     * read-then-insert check. A partial unique index makes the second insert
     * fail instead.
     */
    uniqueIndex("charge_sessions_one_active_per_charger")
      .on(t.chargerId)
      .where(sql`${t.status} = 'active'`),
  ],
);

/**
 * Owner-editable settings. Always exactly one row, id 1.
 *
 * The DuitNow QR is stored as a data URL. It is one small image, read on every
 * receipt, and keeping it in the database means backups carry it and there is
 * no upload directory to mount, back up or forget on a server move.
 */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  siteName: text("site_name").notNull().default("Plagsini Mini"),
  payeeName: text("payee_name"),
  duitnowQr: text("duitnow_qr"),
  paymentNote: text("payment_note"),
  /** Shown on the receipt so a guest who cannot pay by QR can still reach the owner. */
  contactPhone: text("contact_phone"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Admin = typeof admins.$inferSelect;
export type User = typeof users.$inferSelect;
export type ChargeSession = typeof chargeSessions.$inferSelect;
export type Settings = typeof settings.$inferSelect;
