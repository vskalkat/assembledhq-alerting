import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const globalDatabase = globalThis as typeof globalThis & { intradayPool?: Pool };

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Set DATABASE_URL to connect to Postgres.");
  }

  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 5_000,
  });

  if (process.env.VERCEL === "1") attachDatabasePool(pool);

  return pool;
}

function createDatabase() {
  const pool = globalDatabase.intradayPool ?? createPool();
  if (process.env.NODE_ENV === "development") globalDatabase.intradayPool = pool;

  return drizzle(pool);
}

let database: ReturnType<typeof createDatabase> | undefined;

export function getDb() {
  return (database ??= createDatabase());
}
