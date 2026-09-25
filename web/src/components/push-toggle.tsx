"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellIcon, BellOffIcon } from "@/components/icons";
import {
  accountOptIn,
  pushSupported,
  register,
  resyncOnce,
  serverKey,
  unregister,
} from "@/lib/push-client";

/**
 * The switch for "tell me when my charge is done", which is four different
 * conversations depending on the device.
 *
 * Android: works from a browser tab. Ask, subscribe, done.
 *
 * iOS/iPadOS: Safari 16.4 added Web Push, but only for a web app that has been
 * added to the home screen. From a Safari tab, `PushManager` is not there at
 * all. A live switch in that state cannot work, so it is shown disabled with
 * the one step that fixes it.
 *
 * Both: permission must be requested from inside a user gesture. Asking on
 * mount is both rejected by browsers and the reason people block notifications
 * for a site forever, so nothing here asks without a tap.
 *
 * Denied is a dead end by design. Once refused, a site cannot ask again from
 * script on any major browser, so the honest response is to say where the
 * setting lives rather than to show a switch that silently does nothing.
 *
 * "On" means the account has opted in and this browser has permission. The
 * device registration itself is refreshed by resyncOnce, which also runs from
 * the tab bar after every sign-in.
 */

type State =
  | "checking"
  | "unsupported"
  | "ios-needs-install"
  | "server-disabled"
  | "denied"
  | "off"
  | "on";

function isIosLike(): boolean {
  const ua = window.navigator.userAgent;
  // iPadOS reports as Macintosh, so touch points are the reliable tell. Same
  // check as the install prompt; they must agree or the advice contradicts.
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

const SUBTITLE: Record<Exclude<State, "checking" | "unsupported" | "server-disabled">, string> = {
  on: "We'll ping you the moment it's full",
  off: "Get pinged when your charge is done",
  "ios-needs-install": "Add the app to your Home Screen first",
  denied: "Blocked in your phone settings",
};

/** The longer explanation, shown when someone taps a switch that cannot move. */
const WHY: Partial<Record<State, string>> = {
  "ios-needs-install":
    "On iPhone and iPad, notifications only work once the app is on your home screen. Tap Share, then Add to Home Screen, and open HICOM Charge from there.",
  denied:
    "Notifications are blocked for this site, and the browser will not let the app ask again. Turn them on in your device settings under notifications for HICOM Charge.",
};

export function PushToggle() {
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((text: string, tone: "ok" | "warn" = "ok", sticky = false) => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
    setNote({ text, tone });
    if (!sticky) noteTimer.current = setTimeout(() => setNote(null), 4500);
  }, []);

  useEffect(() => () => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const set = (s: State) => {
      if (!cancelled) setState(s);
    };

    (async () => {
      if (!("serviceWorker" in navigator)) return set("unsupported");
      // On iOS the absence of PushManager means "not installed to the home
      // screen", which is fixable. Everywhere else it means the browser
      // genuinely cannot do this.
      if (!pushSupported()) {
        return set(isIosLike() && !isStandalone() ? "ios-needs-install" : "unsupported");
      }
      // No keys on the server means the feature is switched off for this
      // deployment, which is not the same as the phone being incapable.
      if (!(await serverKey())) return set("server-disabled");
      if (Notification.permission === "denied") return set("denied");

      const { optIn } = await accountOptIn();
      if (!optIn || Notification.permission !== "granted") return set("off");
      // Opted in with permission: make sure this device is actually registered
      // before claiming it is on.
      set((await resyncOnce()) ? "on" : "off");
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    setBusy(true);
    setNote(null);
    try {
      // Inside the tap, as both platforms require.
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setState("denied");
        return;
      }
      if (permission !== "granted") {
        flash("Permission was dismissed. Tap again when you are ready.", "warn");
        return;
      }
      const key = await serverKey();
      if (!key) {
        setState("server-disabled");
        return;
      }
      await register(key);
      setState("on");
      flash("Done. You'll be notified when your charge finishes.");
    } catch {
      flash("Could not turn notifications on. Please try again.", "warn");
    } finally {
      setBusy(false);
    }
  }, [flash]);

  const disable = useCallback(async () => {
    setBusy(true);
    setNote(null);
    try {
      await unregister();
      setState("off");
    } catch {
      flash("Could not turn notifications off. Please try again.", "warn");
    } finally {
      setBusy(false);
    }
  }, [flash]);

  const test = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const { sent } = await res.json();
      // Accepted by the push service is all we can honestly claim. Whether the
      // phone shows it depends on the phone.
      flash(
        sent > 0 ? "Test sent. It should arrive in a few seconds." : "This device is not registered yet. Turn the switch off and on.",
        sent > 0 ? "ok" : "warn",
      );
    } catch {
      flash("Could not send the test.", "warn");
    } finally {
      setBusy(false);
    }
  }, [flash]);

  if (state === "checking" || state === "unsupported" || state === "server-disabled") {
    // Nothing useful to say. A browser that cannot do this does not need to be
    // told so on every visit.
    return null;
  }

  const on = state === "on";
  const locked = state === "ios-needs-install" || state === "denied";

  function toggle() {
    if (busy) return;
    if (locked) {
      flash(WHY[state] ?? "", "warn", true);
      return;
    }
    void (on ? disable() : enable());
  }

  return (
    <div
      className="surface rise mt-4 rounded-[20px] border border-white/70 bg-white/[0.93] shadow-[0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-md"
      style={{ "--index": 3 } as React.CSSProperties}
    >
      <div className="flex items-center gap-3 px-4 py-3.5">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] transition-colors duration-300 ${
            on
              ? "bg-[linear-gradient(135deg,#08b981,#18cfa0)] text-white shadow-[0_6px_16px_rgba(8,185,129,0.35)]"
              : "bg-[var(--color-surface-sunken)] text-[var(--color-ink-muted)]"
          }`}
        >
          {on ? <BellIcon size={19} /> : <BellOffIcon size={19} />}
        </span>

        <div className="min-w-0 flex-1">
          <div className="text-[0.875rem] font-semibold text-[var(--color-ink)]">Charging alerts</div>
          <div className="truncate text-[0.75rem] text-[var(--color-ink-muted)]">
            {SUBTITLE[state]}
            {on ? (
              <>
                {" · "}
                <button
                  type="button"
                  onClick={test}
                  disabled={busy}
                  className="font-semibold text-[#08a978] underline-offset-2 hover:underline disabled:opacity-50"
                >
                  Test
                </button>
              </>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Charging alerts"
          onClick={toggle}
          disabled={busy}
          className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors duration-300 disabled:cursor-wait ${
            on ? "bg-[#08b981]" : locked ? "bg-[#0f2b3c]/10" : "bg-[#0f2b3c]/20"
          }`}
        >
          <span
            className={`absolute left-[3px] top-[3px] flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.25)] transition-transform duration-300 ${
              on ? "translate-x-[22px]" : "translate-x-0"
            }`}
          >
            {busy ? (
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-[#08b981] border-t-transparent" />
            ) : null}
          </span>
        </button>
      </div>

      {note ? (
        <p
          role="status"
          className={`border-t border-[var(--color-line)] px-4 py-2.5 text-[0.75rem] leading-[1.5] ${
            note.tone === "ok" ? "text-[#0e8a5f]" : "text-[var(--color-ink-muted)]"
          }`}
        >
          {note.text}
        </p>
      ) : null}
    </div>
  );
}
