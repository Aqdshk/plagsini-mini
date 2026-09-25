ALTER TABLE "charge_sessions" ADD COLUMN "start_notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "charge_sessions" ADD COLUMN "alert_kind" text;--> statement-breakpoint
ALTER TABLE "charge_sessions" ADD COLUMN "alert_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "charge_sessions" ADD COLUMN "alert_notified_at" timestamp with time zone;