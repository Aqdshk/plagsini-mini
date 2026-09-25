ALTER TABLE "staff" ADD COLUMN "push_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Anyone with a registered device had turned notifications on.
UPDATE "staff" SET "push_opt_in" = true WHERE "id" IN (SELECT "staff_id" FROM "push_subscriptions");
