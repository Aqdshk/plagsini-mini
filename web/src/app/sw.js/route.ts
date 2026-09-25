import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildId } from "@/lib/build-id";

/**
 * The service worker, stamped with the build that is serving it.
 *
 * A browser only installs a worker whose bytes differ from the one it has. The
 * worker source rarely changes, so as a static file it stayed byte-identical
 * across deploys: the browser saw no new worker, never ran activate, and the
 * app on an installed phone was never told anything had changed. Serving it
 * from here prepends the build id, which makes every deploy a new worker, and
 * that is what gets a new version onto a phone that never reloads by itself.
 *
 * Kept out of `public/` for the same reason: a file in there is served
 * statically and would take precedence over this route.
 */

let stamped: { id: string; body: string } | null = null;

function source(): string {
  const id = buildId();
  if (stamped?.id === id) return stamped.body;

  const file = readFileSync(join(process.cwd(), "public", "sw-source.js"), "utf8");
  const body = `const BUILD_ID = ${JSON.stringify(id)};\n${file}`;
  stamped = { id, body };
  return body;
}

export async function GET() {
  return new Response(source(), {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      // Never cached, so the browser compares against the live worker on every
      // check rather than its own copy from last week.
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
