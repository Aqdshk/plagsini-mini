#!/usr/bin/env node
/**
 * Promote a registered staff member to admin.
 *
 *   node scripts/make-admin.mjs aqid@hicom.com.my
 *
 * Deliberately a script and not a screen. Nobody should be able to grant
 * themselves the report that shows every colleague's charging, so the first
 * admin is made by whoever has server access, and only they can make more.
 *
 * Plain .mjs so it runs with bare node, no TypeScript build step, which matters
 * when this is run over SSH on the VPS.
 */
import postgres from "postgres";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** Minimal .env reader: the script runs outside Next, which loads these itself. */
function envFromFiles() {
  for (const file of [".env.local", ".env", "../.env"]) {
    try {
      const text = readFileSync(join(here, "..", file), "utf8");
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
      }
    } catch {
      // Missing file is fine; the variable may already be in the environment.
    }
  }
}

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: node scripts/make-admin.mjs <email>");
  process.exit(1);
}

envFromFiles();
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set and no .env file was found.");
  process.exit(1);
}

const sql = postgres(url, { max: 1 });

try {
  const rows = await sql`
    update staff set role = 'admin'
    where email = ${email}
    returning id, name, email, role
  `;

  if (rows.length === 0) {
    console.error(`No staff account found for ${email}. Register first, then run this.`);
    process.exit(1);
  }

  const u = rows[0];
  console.log(`${u.name} <${u.email}> is now ${u.role}.`);
} finally {
  await sql.end();
}
