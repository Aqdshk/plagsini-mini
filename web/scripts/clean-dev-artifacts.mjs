#!/usr/bin/env node
/**
 * Removes the dev server's generated types before a production build.
 *
 * `next dev` and `next build` both write into `.next`, and they disagree about
 * `.next/dev/types`. When a build runs after the dev server has been up, it
 * reads half-written files and fails with a syntax error inside a file nobody
 * wrote, such as:
 *
 *     .next/dev/types/routes.d.ts(72,3): error TS1128
 *
 * The knock-on effect is worse than the error. A build that dies at the type
 * check leaves the route manifest stale, so routes that plainly exist start
 * returning 404, and the 404 body is Next's own HTML rather than anything the
 * route would have produced. That has now cost two long debugging detours,
 * once chasing a database that was fine and once chasing an API route that was
 * registered correctly.
 *
 * Wired to npm's `prebuild` hook so it runs automatically. Remembering not to
 * build while the dev server is running is not a fix; this is.
 */
import { rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const devTypes = join(root, ".next", "dev");

if (existsSync(devTypes)) {
  rmSync(devTypes, { recursive: true, force: true });
  console.log("cleaned .next/dev before build");
}
