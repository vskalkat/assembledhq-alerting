CREATE TABLE "event_queues" (
	"event_id" text NOT NULL,
	"queue_id" uuid NOT NULL,
	CONSTRAINT "event_queues_event_id_queue_id_pk" PRIMARY KEY("event_id","queue_id")
);
--> statement-breakpoint
ALTER TABLE "event_queues" ADD CONSTRAINT "event_queues_event_id_events_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("event_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "event_queues" ADD CONSTRAINT "event_queues_queue_id_queues_id_fk" FOREIGN KEY ("queue_id") REFERENCES "public"."queues"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "event_queues_queue_id_event_id_idx" ON "event_queues" USING btree ("queue_id","event_id");
--> statement-breakpoint
ALTER TABLE "events" DROP CONSTRAINT "events_queue_id_queues_id_fk";
--> statement-breakpoint
DROP INDEX "events_queue_occurred_at_event_id_idx";
--> statement-breakpoint
ALTER TABLE "events" DROP COLUMN "queue_id";
