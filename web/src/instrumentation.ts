/**
 * Next.js calls this once when the server starts.
 *
 * It is the only hook that runs before any request and outside React, which
 * makes it the right place to start the session watcher. The alternative was a
 * second container with its own copy of the database client and the PlagSini
 * client; this keeps one deployment unit and one place where those live.
 */
export async function register() {
  // The Edge runtime has no timers that outlive a request and no database
  // driver, so the watcher belongs to the Node server process only.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { startSessionWatcher } = await import("@/lib/session-watcher");
  startSessionWatcher();
}
