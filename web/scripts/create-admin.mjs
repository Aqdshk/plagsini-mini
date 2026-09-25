#!/usr/bin/env node
/**
 * Create an owner (admin) account.
 *
 *   node scripts/create-admin.mjs owner@example.com "Owner Name" "password"
 *
 * Deliberately a script and not a screen: there is no sign-up page, so the
 * only way to get into the admin area is to be given an account by someone
 * with server access. Mirrors hashPassword in src/lib/auth.ts.
 */
import postgres from "postgres";
import { randomBytes, scrypt as _scrypt } from "node:crypto";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scrypt = promisify(_scrypt);
const here = dirname(fileURLToPath(import.meta.url));

function envFromFiles() {
  for (const file of [".env.local", ".env", "../.env"]) {
    try {
      for (const line of readFileSync(join(here, "..", file), "utf8").split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
      }
    } catch {
      // Missing file is fine; the variable may already be in the environment.
    }
  }
}

const email = process.argv[2]?.trim().toLowerCase();
const name = process.argv[3]?.trim();
const password = process.argv[4];
if (!email || !name || !password) {
  console.error('Usage: node scripts/create-admin.mjs <email> "<name>" "<password>"');
  process.exit(1);
}
if (password.length < 8) {
  console.error("Password must be at least 8 characters.");
  process.exit(1);
}

envFromFiles();
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set and no .env file was found.");
  process.exit(1);
}

const salt = randomBytes(16);
const key = await scrypt(password, salt, 64);
const hash = `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;

const sql = postgres(url, { max: 1 });
try {
  const rows = await sql`
    insert into admins (name, email, password_hash)
    values (${name}, ${email}, ${hash})
    on conflict (email) do nothing
    returning id, name, email
  `;
  if (rows.length === 0) {
    console.error(`${email} already exists. Use set-password.mjs to change its password.`);
    process.exit(1);
  }
  console.log(`Admin created: ${rows[0].name} <${rows[0].email}>.`);
} finally {
  await sql.end();
}
