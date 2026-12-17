CREATE TABLE "incidents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_id" uuid NOT NULL,
	"queue_id" uuid,
	"agent_id" text,
	"opened_event_id" text NOT NULL,
	"latest_match_event_id" text NOT NULL,
	"closed_event_id" text,
	"closed_at" timestamp with time zone,
	CONSTRAINT "incidents_one_subject" CHECK (("incidents"."queue_id" is null) <> ("incidents"."agent_id" is null)),
	CONSTRAINT "incidents_recovery_is_closed" CHECK ("incidents"."closed_event_id" is null or "incidents"."closed_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incident_id" uuid NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_incident_id_unique" UNIQUE("incident_id")
);
--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_rule_id_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."rules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_queue_id_queues_id_fk" FOREIGN KEY ("queue_id") REFERENCES "public"."queues"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_opened_event_id_events_event_id_fk" FOREIGN KEY ("opened_event_id") REFERENCES "public"."events"("event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_latest_match_event_id_events_event_id_fk" FOREIGN KEY ("latest_match_event_id") REFERENCES "public"."events"("event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_closed_event_id_events_event_id_fk" FOREIGN KEY ("closed_event_id") REFERENCES "public"."events"("event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "incidents_open_queue_idx" ON "incidents" USING btree ("rule_id","queue_id") WHERE "incidents"."closed_at" is null and "incidents"."queue_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "incidents_open_agent_idx" ON "incidents" USING btree ("rule_id","agent_id") WHERE "incidents"."closed_at" is null and "incidents"."agent_id" is not null;