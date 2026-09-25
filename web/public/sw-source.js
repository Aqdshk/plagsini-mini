/**
 * Deliberately conservative service worker.
 *
 * A charging app must never show stale telemetry, so nothing under /api is
 * cached and no network response is served from cache while online. The worker
 * exists to make the app installable, to keep the shell available offline, and
 * to get a new deploy onto phones that have the app installed.
 *
 * Served by the /sw.js route, not as a static file, because that route stamps
 * BUILD_ID into the first line. A browser only treats a worker as new when its
 * bytes change, and this file's bytes would otherwise be identical from one
 * deploy to the next: the worker would never update, and none of the handover
 * below would ever run. The stamp makes every build a new worker.
 */
const SHELL = "hicom-shell-" + BUILD_ID;

/**
 * Whether this worker replaces one that was already running.
 *
 * Read during install, when the old worker is still the active one. On a first
 * install there is nothing to replace and nothing to reload.
 */
const isUpdate = Boolean(self.registration.active);

/** Clients that answered "I can tell the user myself". */
const acked = new Set();

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll(["/", "/offline"])),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k)));
      await self.clients.claim();
      if (isUpdate) await handOver();
    })(),
  );
});

/**
 * Get the running app onto the new build.
 *
 * Every open window is told a new version exists. A window running a build
 * that has the update banner answers, and the person decides when to take it.
 * A window from a build old enough to know nothing about any of this cannot
 * answer, and would otherwise sit on the old app indefinitely: the phone shows
 * yesterday's screens and nothing in it will ever say why. Those are reloaded
 * for them, after a pause long enough for a live window to speak up.
 */
async function handOver() {
  const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (clients.length === 0) return;

  for (const client of clients) client.postMessage({ type: "NEW_VERSION", buildId: BUILD_ID });

  await new Promise((resolve) => setTimeout(resolve, 3000));

  const still = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of still) {
    if (acked.has(client.id)) continue;
    // navigate() is not implemented everywhere; the polling in the app covers
    // the rest.
    if (typeof client.navigate === "function") client.navigate(client.url).catch(() => {});
  }
}

/**
 * The page asks for the update when the person taps "Update".
 *
 * skipWaiting also runs on install, so this only matters for the case where a
 * new worker was already parked in "waiting" because the old one still had
 * clients: without this the reload would land back on the old shell.
 */
self.addEventListener("message", (event) => {
  if (!event.data) return;
  if (event.data.type === "SKIP_WAITING") self.skipWaiting();
  // "I have the update banner, do not reload me."
  if (event.data.type === "WATCHER_ACK" && event.source) acked.add(event.source.id);
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never serve a cached charging session. Wrong kWh is worse than no kWh.
  if (url.pathname.startsWith("/api/")) return;

  // Navigations: network first, shell only as a last resort.
  //
  // The fallback is awaited rather than chained with ||, which was the bug
  // here: caches.match returns a promise, a promise is always truthy, so the
  // second branch was unreachable and a miss on /offline resolved to undefined.
  // respondWith(undefined) is a network error, which is exactly the blank
  // browser error page this exists to avoid.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          return (
            (await caches.match("/offline")) ||
            (await caches.match("/")) ||
            new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } })
          );
        }
      })(),
    );
  }
});

/**
 * ── Push ───────────────────────────────────────────────────────────────────
 *
 * The service worker is the only thing still running once the tab is closed and
 * the phone is locked, which is exactly when a driver needs to hear that their
 * charge has finished. The browser wakes it for a push event, gives it a few
 * seconds, and shows whatever notification it asks for.
 *
 * One rule the platforms enforce and it is worth stating plainly: a push that
 * arrives without showing a notification is treated as abuse, and browsers
 * respond by showing a generic "this site was updated in the background"
 * message or by revoking the subscription. So every branch below ends in
 * showNotification, including the one where the payload made no sense.
 */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Malformed or absent payload. Still has to surface something.
  }

  const title = typeof data.title === "string" ? data.title : "HICOM Charge";
  const body =
    typeof data.body === "string" ? data.body : "Your charging session has an update.";
  const url = typeof data.url === "string" ? data.url : "/";
  const actions = Array.isArray(data.actions)
    ? data.actions
        .filter((a) => a && typeof a.action === "string" && typeof a.title === "string")
        .slice(0, 2)
    : [];

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      // The app icon, so the notification looks like the app rather than like
      // the browser.
      icon: "/icons/icon-192.png",
      // Android draws the badge in the status bar using only its alpha
      // channel, so it has to be a white glyph on transparent. The full-colour
      // app icon here came out as a plain white square.
      badge: "/icons/badge-96.png",
      // Shown when expanded on Android and desktop Chrome; iOS ignores it.
      image: typeof data.image === "string" ? data.image : undefined,
      actions,
      vibrate: [180, 80, 180],
      timestamp: Date.now(),
      // Notifications sharing a tag replace each other. One session produces
      // one line in the shade even if the server sends twice.
      tag: typeof data.tag === "string" ? data.tag : "hicom-charge",
      renotify: true,
      // A finished charge means a car is occupying a bay someone else wants.
      // It should stay on screen until acknowledged, not fade after a moment.
      requireInteraction: true,
      data: { url },
    }),
  );
});

/**
 * Clicking the notification should land on the session it is about.
 *
 * If the app is already open somewhere, that window is focused and navigated
 * rather than a second one being opened, because two copies of a live charging
 * screen polling the same session is confusing and pointless.
 */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // "Got it" is an acknowledgement, not a request to open the app.
  if (event.action === "dismiss") return;

  const target = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if (new URL(client.url).origin !== self.location.origin) continue;
          if ("focus" in client) {
            if ("navigate" in client) client.navigate(target).catch(() => {});
            return client.focus();
          }
        }
        return self.clients.openWindow(target);
      }),
  );
});

/**
 * A push service may retire an endpoint and hand the browser a new one. Without
 * this the app would go quiet permanently, with nothing in the UI to suggest
 * anything had changed.
 */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const applicationServerKey =
        event.oldSubscription && event.oldSubscription.options
          ? event.oldSubscription.options.applicationServerKey
          : undefined;
      if (!applicationServerKey) return;

      try {
        const fresh = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fresh.toJSON()),
        });
      } catch {
        // Nothing useful to do from here. The next visit to the app resubscribes.
      }
    })(),
  );
});
