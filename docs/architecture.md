# Production architecture

This diagram shows how Intraday could scale beyond the take-home implementation. Kafka would buffer incoming events so rule evaluation and queue summaries could run independently. Delivery workers would send alerts and retry transient failures.

[![Proposed Intraday architecture showing Kafka ingestion, rule evaluation, queue summaries, and alert delivery](production-architecture.png)](production-architecture.png)

## Proposed data models

The diagram includes an optional `queue_latest` table for fast dashboard reads and models for users and alert recipients. The take-home implementation links events to queues through `event_queues` and reads the latest snapshots from `events`. See the [Drizzle schema](../src/server/db/schema.ts) for the database used by the demo.

[![Proposed Intraday data models for queues, events, rules, incidents, and notifications](production-data-models.png)](production-data-models.png)
