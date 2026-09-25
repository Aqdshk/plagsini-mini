CREATE TABLE "admins" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"admin_id" integer NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "charge_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"transaction_ref" text NOT NULL,
	"device_token_hash" text NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text NOT NULL,
	"plate" text,
	"charger_id" text NOT NULL,
	"charger_name" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"status" text DEFAULT 'active' NOT NULL,
	"duration_sec" integer,
	"energy_kwh" real,
	"peak_kw" real,
	"last_soc" real,
	"stop_reason" text,
	"closed_by_watcher_at" timestamp with time zone,
	"rate_per_kwh" numeric(10, 2) NOT NULL,
	"amount" numeric(10, 2),
	"payment_status" text DEFAULT 'unpaid' NOT NULL,
	"customer_paid_claim_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"payment_note" text
);
--> statement-breakpoint
CREATE TABLE "chargers" (
	"id" serial PRIMARY KEY NOT NULL,
	"charge_point_id" text NOT NULL,
	"name" text NOT NULL,
	"location" text,
	"connector_type" text,
	"max_power_kw" real,
	"rate_per_kwh" numeric(10, 2) DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"site_name" text DEFAULT 'Plagsini Mini' NOT NULL,
	"payee_name" text,
	"duitnow_qr" text,
	"payment_note" text,
	"contact_phone" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admins_email_unique" ON "admins" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_sessions_token_unique" ON "auth_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "auth_sessions_admin_idx" ON "auth_sessions" USING btree ("admin_id");--> statement-breakpoint
CREATE UNIQUE INDEX "charge_sessions_ref_unique" ON "charge_sessions" USING btree ("transaction_ref");--> statement-breakpoint
CREATE INDEX "charge_sessions_device_idx" ON "charge_sessions" USING btree ("device_token_hash");--> statement-breakpoint
CREATE INDEX "charge_sessions_started_idx" ON "charge_sessions" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "charge_sessions_payment_idx" ON "charge_sessions" USING btree ("payment_status");--> statement-breakpoint
CREATE UNIQUE INDEX "charge_sessions_one_active_per_charger" ON "charge_sessions" USING btree ("charger_id") WHERE "charge_sessions"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "chargers_cpid_unique" ON "chargers" USING btree ("charge_point_id");