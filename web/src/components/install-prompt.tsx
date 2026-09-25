"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * "Add to home screen", which is two completely different things depending on
 * the phone.
 *
 * Android/Chrome fires `beforeinstallprompt`, which we capture and replay when
 * the user taps our own button. iOS Safari has no equivalent API at all: Apple
 * exposes no way to trigger or even detect the Add to Home Screen sheet, so the
 * only honest thing to do there is show where the button lives. Faking a
 * "tap here to install" button on iOS just sends people to a dead end.
 */

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/** Never changes after load, so nothing to subscribe to. */
const noSubscribe = () => () => {};

/**
 * Reads a browser-only fact without breaking hydration.
 *
 * The server has no user agent and no display mode, so it must render the same
 * markup the browser first renders, then update. useSyncExternalStore is the
 * supported way to say that: the server snapshot is false, the client snapshot
 * is the truth, and React reconciles after hydration without a mismatch. An
 * earlier version read `window` in a useState initialiser, which renders one
 * thing on the server and another in the browser.
 */
function useBrowserFact(read: () => boolean): boolean {
  return useSyncExternalStore(noSubscribe, read, () => false);
}

/** iPadOS reports as Macintosh, so touch points are the reliable tell. */
const readIos = () => {
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
};

/** Already launched from the home screen: nothing to offer. */
const readStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (window.navigator as { standalone?: boolean }).standalone === true;

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  const isIos = useBrowserFact(readIos);
  const installed = useBrowserFact(readStandalone) || justInstalled;

  useEffect(() => {
    if (installed) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as InstallEvent);
    };
    const onInstalled = () => setJustInstalled(true);

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [installed]);

  if (installed) return null;
  if (!deferred && !isIos) return null;

  return (
    <div className="surface rise mt-8 rounded-[20px] bg-[var(--color-surface)] p-5 shadow-[0_18px_44px_rgba(0,0,0,0.28)]">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--color-ink)]">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="var(--color-volt)" />
          </svg>
        </div>
        <div className="min-w-0">
          <p className="text-[0.875rem] font-medium text-[var(--color-ink)]">
            Skip the QR code next time
          </p>
          <p className="mt-1 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-muted)]">
            Add Plagsini Mini to your home screen and it opens like any other app.
          </p>
        </div>
      </div>

      {deferred ? (
        <button
          onClick={async () => {
            await deferred.prompt();
            const { outcome } = await deferred.userChoice;
            if (outcome === "accepted") setJustInstalled(true);
            setDeferred(null);
          }}
          className="mt-4 w-full rounded-[14px] bg-[linear-gradient(135deg,#08b981,#18cfa0)] px-5 py-3 text-[0.875rem] font-bold text-white transition active:scale-[0.98]"
        >
          Add to home screen
        </button>
      ) : (
        <>
          <button
            onClick={() => setShowIosHelp((v) => !v)}
            className="mt-4 w-full rounded-[6px] border border-[var(--color-line)] px-5 py-3 text-[0.875rem] font-medium text-[var(--color-ink)] transition active:scale-[0.98]"
          >
            {showIosHelp ? "Hide steps" : "Show me how"}
          </button>

          {showIosHelp ? (
            <ol className="mt-4 space-y-3 border-t border-[var(--color-line)] pt-4">
              {[
                { step: "Tap the Share button at the bottom of Safari.", icon: "share" },
                { step: "Scroll down and tap Add to Home Screen.", icon: "plus" },
                { step: "Tap Add. The icon appears with your other apps.", icon: "check" },
              ].map((s, i) => (
                <li key={s.icon} className="flex gap-3">
                  <span className="tnum mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-sunken)] font-[family-name:var(--font-geist-mono)] text-[0.6875rem] text-[var(--color-ink-muted)]">
                    {i + 1}
                  </span>
                  <span className="text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">
                    {s.step}
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
        </>
      )}
    </div>
  );
}
