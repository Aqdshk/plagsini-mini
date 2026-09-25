CREATE TABLE "chargers" (
	"id" serial PRIMARY KEY NOT NULL,
	"charge_point_id" text NOT NULL,
	"name" text NOT NULL,
	"location" text,
	"connector_type" text,
	"max_power_kw" real,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "chargers_cpid_unique" ON "chargers" USING btree ("charge_point_id");