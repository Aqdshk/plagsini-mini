/**
 * Diagnostic: does the app's own connection string see the charging bays?
 *
 * Written because /c/HCM-A01 returned 404 while psql against the container
 * showed the row present and active. That combination means either the app is
 * pointed at a different database, or the query itself is filtering it out.
 */
import postgres from "postgres";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const env = readFileSync(join(here, "..", ".env.local"), "utf8");
const url = env.match(/DATABASE_URL=(.*)/)[1].trim();

console.log("url        :", url.replace(/:[^:@]*@/, ":***@"));

const sql = postgres(url, { max: 1 });
try {
  const db = await sql`select current_database() as db, inet_server_port() as port`;
  console.log("database   :", db[0].db, "port", db[0].port);

  const all = await sql`select charge_point_id, active from chargers order by sort_order`;
  console.log("all rows   :", all.length);
  for (const r of all) console.log("   ", r.charge_point_id, "active =", r.active);

  const activeOnly = await sql`select charge_point_id from chargers where active = true`;
  console.log("active = true:", activeOnly.length);
} catch (e) {
  console.log("ERROR      :", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
