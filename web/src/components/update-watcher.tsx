"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Tells an installed app that a new version is out, and updates it on a tap.
 *
 * An installed PWA is the problem case. From the home screen it opens a
 * process the phone keeps alive for days: no address bar, no refresh gesture
 * anyone thinks to use, and iOS in particular will happily resume a month-old
 * copy. So a deploy reaches browser tabs quickly and installed phones almost
 * never, and the person who was told a fix had shipped keeps seeing the old
 * screen.
 *
 * The page carries the build it was rendered by; the app asks the server what
 * is live now. Different values mean this copy is stale. Checks run when the
 * app is opened or brought back to the front, which is exactly when a phone
 * resumes a suspended app, and every so often for a screen left on.
 *
 * The update itself is just a reload, but the service worker has to be told to
 * hand over first, or the old one keeps serving the old shell.
 */

/** A screen left open should still notice, without polling hard. */
const CHECK_EVERY_MS = 15 * 60_000;

/** Reloading in a loop helps nobody, so a failed update is only tried once. */
const RELOAD_GUARD = "hicom:updating";

export function UpdateWatcher({ buildId }: { buildId: string }) {
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    try {
      // Ask the service worker to look for a new one at the same time: on a
      // resumed app this is the thing that has not happened in days.
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready.then((reg) => reg.update()).catch(() => {});
      }

      const res = await fetch("/api/version", { cache: "no-store" });
      if (!res.ok) return;
      const live = (await res.json()) as { buildId?: string };
      if (typeof live.buildId === "string" && live.buildId !== buildId) setStale(true);
    } catch {
      // Offline, or the server is restarting mid-deploy. Nothing to say.
    }
  }, [buildId]);

  useEffect(() => {
    // "dev" means there is no build to compare against.
    if (buildId === "dev") return;

    try {
      sessionStorage.removeItem(RELOAD_GUARD);
    } catch {
      // Private mode. The guard is a convenience, not a requirement.
    }

    // Not immediately: the first seconds belong to rendering the screen
    // somebody opened, not to asking about versions.
    const first = setTimeout(check, 2_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [buildId, check]);

  /**
   * The service worker's own announcement.
   *
   * A new worker activates as soon as a deploy lands, which is usually well
   * before the next poll, and on a resumed phone it may be the first sign of
   * anything. Answering it matters as much as hearing it: a window that does
   * not answer is treated as too old to have this banner and is reloaded for
   * the person instead (see sw-source.js).
   */
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; buildId?: string } | null;
      if (data?.type !== "NEW_VERSION") return;
      if (typeof data.buildId === "string" && data.buildId === buildId) return;
      // Answer the worker that spoke, falling back to whichever one controls
      // this page: right after a handover the controller may not be set yet.
      const sender = event.source as ServiceWorker | null;
      const ack = { type: "WATCHER_ACK" };
      if (sender && "postMessage" in sender) sender.postMessage(ack);
      else navigator.serviceWorker.controller?.postMessage(ack);
      setStale(true);
    };

    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [buildId]);

  /**
   * A stale app that tries to load a file the deploy removed.
   *
   * Next splits the app into hashed files and fetches them as screens are
   * opened. After a deploy those names no longer exist, so an old copy taps
   * "History" and gets a chunk error instead of a page: a dead screen with no
   * explanation. Reload once, which is the fix, guarded so a genuinely broken
   * build cannot put the phone in a reload loop.
   */
  useEffect(() => {
    const stale = (reason: unknown) => {
      const text = String(
        (reason as { message?: string })?.message ?? reason ?? "",
      );
      return (
        text.includes("ChunkLoadError") ||
        text.includes("Loading chunk") ||
        text.includes("Failed to fetch dynamically imported module") ||
        text.includes("error loading dynamically imported module")
      );
    };

    const recover = (reason: unknown) => {
      if (!stale(reason)) return;
      try {
        if (sessionStorage.getItem(RELOAD_GUARD)) return;
        sessionStorage.setItem(RELOAD_GUARD, "1");
      } catch {
        // Without storage there is no guard, so do nothing rather than risk a
        // loop.
        return;
      }
      window.location.reload();
    };

    const onError = (e: ErrorEvent) => recover(e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => recover(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  const update = useCallback(async () => {
    setBusy(true);
    try {
      sessionStorage.setItem(RELOAD_GUARD, "1");
    } catch {
      // As above.
    }

    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        // A worker sitting in "waiting" serves nothing until the old one is
        // gone. Tell it to take over now, so the reload lands on the new app.
        if (reg?.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      }
    } catch {
      // Reload anyway: the page itself comes from the network.
    }

    window.location.reload();
  }, []);

  if (!stale) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-4 pb-[calc(env(safe-area-inset-bottom)+6.5rem)]">
      <div
        role="status"
        className="pointer-events-auto mx-auto flex max-w-lg items-center gap-3 rounded-[16px] border border-white/15 bg-[#0a2233]/95 px-4 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#08b981,#18cfa0)]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 21v-12" />
            <path d="m7 14 5-5 5 5" />
            <path d="M5 3h14" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.875rem] font-semibold text-white">A new version is ready</p>
          <p className="text-[0.75rem] text-white/55">Update takes a second and keeps you signed in.</p>
        </div>
        <button
          type="button"
          onClick={update}
          disabled={busy}
          className="shrink-0 rounded-[12px] bg-[linear-gradient(135deg,#08b981,#18cfa0)] px-4 py-2 text-[0.8125rem] font-bold text-white transition active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? "Updating…" : "Update"}
        </button>
      </div>
    </div>
  );
}
