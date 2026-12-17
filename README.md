# Intraday

A contact center operations dashboard built with Next.js Pages Router, TypeScript, Tailwind CSS, TanStack Query, Drizzle, and PostgreSQL.

## Architecture

The ingestion CLI saves new events and evaluates matching rules in one PostgreSQL transaction. A new incident creates an Inbox alert, and the demo delivery service logs it after commit. The Next.js API routes serve Queue Health, Events, Rules, and Inbox from the same database.

See the [proposed production architecture](docs/architecture.md) for how ingestion, queue summaries, and alert delivery could scale.

## Local development

Use Node.js 24 and Docker with the Compose plugin. From the repository root, run:

```sh
npm ci
cp .env.example .env.local
npm run db:up
npm run dev
```

Open [localhost:3000](http://localhost:3000). The database is available on port 54329. If you already have Postgres, set `DATABASE_URL` to a development database and skip `db:up`. To stop the Compose database and retain its data, run `npm run db:stop`.

Run `npm run check` for lint and type checks, and `npm run build` for a production build.

## Tests

Run `npm test` to run Vitest. Integration tests apply the checked-in migrations to isolated, in-memory PostgreSQL instances.

## Import sample events

With your development database running and `DATABASE_URL` configured, apply the migrations and import the JSONL file:

```sh
npm run db:migrate
npm run db:backfill:events -- /path/to/events.jsonl
```

The import stores each feed timestamp in `events.occurred_at` and keeps the original event in `events.payload`. The first row for each event ID is kept. Reruns preserve existing events and queue names. A malformed row reports its file and line number. Batches already committed remain available, so you can fix the file and rerun the import.

Queue associations live in `event_queues`. The importer writes each event and its links in the same transaction. A queue snapshot must link to exactly one queue, and agent events can link to any queues listed in the feed.

For a disposable local database seeded before migration `0001`, recreate the database and run the commands above to rebuild queue links from the JSONL file.

Open **Queue Health** for the latest snapshot per queue. The charts start at **Last 3 hours**. To view the sample history, select **Custom range** and use May 26, 2026, from 09:00 to 10:45 UTC.

Ranges over six hours use hourly rollups, and ranges over two weeks use daily rollups. The staffing line shows average available agents, with the observed minimum and maximum in the tooltip.

Open **Events** to browse the imported records from newest to oldest. Apply a time range, one or more queues, or an event type to narrow the log. With an event type selected, use **Add filter** to compare one of its fields to a value or another compatible field. For example, compare **Longest wait (seconds)** to **SLA target (seconds)** to find snapshots that exceeded their queue's SLA. **Load older events** appends the next batch for the applied filters.

Open **Rules** to create or edit a saved rule. Choose an event type, select queues or use **All queues**, and add any conditions that events must match.

## Ingest a new event

With the sample events imported, save an enabled rule named **Billing SLA**. Select **Queue snapshot**, the **Billing** queue, and **Longest wait (seconds)** greater than **SLA target (seconds)**. Run the migrations and ingest one event from standard input.

```sh
npm run db:migrate
npm run events:ingest -- - <<'JSON'
{"event_id":"demo-billing-breach-1","type":"queue_snapshot","ts":"2026-05-26T10:31:00Z","queue_id":"billing","tickets_waiting":18,"longest_wait_sec":130,"sla_target_sec":120}
JSON
```

You can also pass a JSON file with `npm run events:ingest -- ./event.json`. Use a fresh event ID and a timestamp at least as recent as the queue's latest observation. The ingestion handler saves the event and evaluates enabled rules in scope. After the transaction commits, it calls the delivery service once per new incident. The demo delivery service logs each alert. Open **Inbox** and refresh to see the alert.

Reusing the event ID skips evaluation. Older observations appear in **Events** and leave the incident state unchanged. To recover the Billing incident, ingest a second event with a fresh ID, a later timestamp, and `longest_wait_sec` at or below 120. Editing the rule's matching criteria or disabling it closes its open incidents and preserves its history.

## Project structure

| Path | Responsibility |
| --- | --- |
| `src/pages` | Pages Router entries and global providers. HTTP endpoints live in `src/pages/api`. |
| `src/api` | Shared Axios client, API contracts, and TanStack Query hooks organized by resource. |
| `src/features` | Product UI and feature-specific interaction logic. |
| `src/components/ui` | UI primitives shared by multiple features. |
| `src/lib/query` | Shared TanStack Query client setup. |
| `src/lib/types` | Shared domain types and their runtime constants. |
| `src/server` | Server-side business logic and infrastructure. Put database access in `src/server/db`. |
| `src/styles` | Tailwind CSS entry point and shared theme. |
| `drizzle` | Versioned SQL migrations generated from the schema. |

Pages compose features. API routes call server modules, where business logic can also be called from a script or worker.

## Vercel and Neon

Use the Next.js preset in Vercel and connect a Neon Postgres database. The server uses the pooled `DATABASE_URL`. For migrations, Drizzle prefers `DATABASE_URL_UNPOOLED` when provided and falls back to `DATABASE_URL`. Use separate database branches for deployed previews and the shared demo. [Vercel integration guide](https://neon.com/docs/guides/vercel-managed-integration)

After a schema change, run `npm run db:generate` to create a migration, then `npm run db:migrate` against the intended database before releasing code that depends on it.
