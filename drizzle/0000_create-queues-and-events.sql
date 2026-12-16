CREATE TABLE "events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"queue_id" uuid,
	"agent_id" text,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "queues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_id" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "queues_external_id_unique" UNIQUE("external_id")
);
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_queue_id_queues_id_fk" FOREIGN KEY ("queue_id") REFERENCES "public"."queues"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_occurred_at_event_id_idx" ON "events" USING btree ("occurred_at","event_id");--> statement-breakpoint
CREATE INDEX "events_queue_occurred_at_event_id_idx" ON "events" USING btree ("queue_id","occurred_at","event_id");--> statement-breakpoint
CREATE INDEX "events_type_occurred_at_event_id_idx" ON "events" USING btree ("type","occurred_at","event_id");