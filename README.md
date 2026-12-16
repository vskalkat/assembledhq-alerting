# Intraday

A contact center operations dashboard built with Next.js Pages Router, TypeScript, Tailwind CSS, TanStack Query, Drizzle, and PostgreSQL.

## Local development

Use Node.js 24 and Docker with the Compose plugin. From the repository root, run:

```sh
npm ci
cp .env.example .env.local
npm run db:up
npm run dev
```

Open [localhost:3000](http://localhost:3000). The database is available on port 54329. If you already have Postgres, set `DATABASE_URL` to a development database and skip `db:up`. The current scaffold renders before a database connection is needed. To stop the Compose database and retain its data, run `npm run db:stop`.

Run `npm run check` for lint and type checks, and `npm run build` for a production build.

## Project structure

| Path | Responsibility |
| --- | --- |
| `src/pages` | Pages Router entries and global providers. HTTP endpoints live in `src/pages/api`. |
| `src/features` | Product features. Keep their UI, query hooks, and API contracts together by feature. |
| `src/components/ui` | UI primitives shared by multiple features. |
| `src/lib/query` | Shared TanStack Query client setup. |
| `src/server` | Server-side business logic and infrastructure. Put database access in `src/server/db`. |
| `src/styles` | Tailwind CSS entry point and shared theme. |
| `drizzle` | Versioned SQL migrations generated from the schema. |

Pages compose features. API routes call server modules, where business logic can also be called from a script or worker.

## Vercel and Neon

Use the Next.js preset in Vercel and connect a Neon Postgres database. The server uses the pooled `DATABASE_URL`. For migrations, Drizzle prefers `DATABASE_URL_UNPOOLED` when provided and falls back to `DATABASE_URL`. Use separate database branches for deployed previews and the shared demo. [Vercel integration guide](https://neon.com/docs/guides/vercel-managed-integration)

Once the schema is defined, run `npm run db:generate` to create a migration, then `npm run db:migrate` against the intended database before releasing code that depends on it. The schema and migrations are empty in the scaffold.
