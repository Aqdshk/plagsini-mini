#!/usr/bin/env node
/**
 * Set a staff member's password from the command line.
 *
 *   node scripts/set-password.mjs aqid@hicom.com.my "new-password"
 *
 * For recovering an account when nobody can sign in, and for setting up a test
 * login. There is deliberately no forgotten-password flow in the app itself:
 * this is an internal tool for a single site, and an email reset flow is a
 * whole subsystem to build, secure and maintain for a problem that a person
 * with server access can solve in one command.
 *
 * Mirrors hashPassword in src/lib/auth.ts. If that changes, change this too.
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
const password = process.argv[3];
if (!email || !password) {
  console.error('Usage: node scripts/set-password.mjs <email> "<password>"');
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
    update staff set password_hash = ${hash}
    where email = ${email}
    returning name, email, role
  `;
  if (rows.length === 0) {
    console.error(`No staff account found for ${email}.`);
    process.exit(1);
  }
  // Existing sessions keep working; sign out everywhere if that matters.
  console.log(`Password set for ${rows[0].name} <${rows[0].email}> (${rows[0].role}).`);
} finally {
  await sql.end();
}
