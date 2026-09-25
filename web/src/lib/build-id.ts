import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Which build of the app this server is running.
 *
 * Next writes a fresh identifier into `.next/BUILD_ID` on every build, and the
 * standalone output carries that file, so it costs nothing to produce and
 * changes exactly when a deploy happens.
 *
 * It exists for one reason: an installed PWA does not reload. Someone adds the
 * app to their home screen, and from then on they open it from a warm process
 * that keeps running whatever JavaScript it started with. A deploy changes the
 * server, and they can carry on for days on the old app, wondering why a fix
 * they were told about is not there. The page is rendered with this value; the
 * browser polls for the current one and tells them when the two differ.
 *
 * Read once: the file cannot change under a running server, since a deploy
 * replaces the container.
 */
let cached: string | null = null;

export function buildId(): string {
  if (cached) return cached;
  try {
    cached = readFileSync(join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim();
  } catch {
    // Development, where there is no build to identify.
    cached = "dev";
  }
  return cached;
}
