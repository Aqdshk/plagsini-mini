import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

type Db = ReturnType<typeof drizzle<typeof schema>>;

/**
 * The connection is opened on first query, never at import.
 *
 * `next build` imports every route module to collect page data. If the pool is
 * created at module scope, the build reads DATABASE_URL, and a build machine
 * that has no database — a Docker image being built, or CI — fails with
 * "Failed to collect page data" and no obvious cause. Deferring the connection
 * means a build needs no database and a running container still fails loudly
 * on the first query if the variable is missing.
 *
 * The global keeps one pool across hot reloads. Next re-evaluates modules on
 * every edit in development, so without it the dev server opens a fresh pool
 * each save and eventually exhausts Postgres connections.
 */
const globalForDb = globalThis as unknown as {
  __hicomSql?: ReturnType<typeof postgres>;
  __hicomDb?: Db;
};

function connect(): Db {
  if (globalForDb.__hicomDb) return globalForDb.__hicomDb;

  const sql =
    globalForDb.__hicomSql ??
    postgres(env.databaseUrl, {
      max: 10,
      idle_timeout: 20,
    });

  const instance = drizzle(sql, { schema });

  // Cached in production too, and that is the whole point.
  //
  // This used to keep the pool only outside production, on the reasoning that
  // the global was a development convenience for hot reloads. But the proxy
  // below calls connect() on every property access, so in production every
  // single `db.select(...)` built a fresh pool of up to ten connections and
  // dropped it on the floor. Postgres allows a hundred clients; with the
  // watcher polling and a few phones on the bay list, the app reached that in
  // minutes and every page then failed with "sorry, too many clients already".
  globalForDb.__hicomSql = sql;
  globalForDb.__hicomDb = instance;
  return instance;
}

/**
 * Behaves exactly like a drizzle instance. The proxy exists only so that
 * touching `db` does not itself open a connection: the pool is created by the
 * first property access, which is the first real query.
 */
export const db = new Proxy({} as Db, {
  get(_target, prop, receiver) {
    return Reflect.get(connect() as object, prop, receiver);
  },
});

export { schema };
