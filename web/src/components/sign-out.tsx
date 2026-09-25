"use client";

import { useState } from "react";
import { logoutAction } from "@/app/actions/auth";
import { forgetRegistration } from "@/lib/push-client";

/**
 * Sign out, and stop this browser receiving that person's notifications.
 *
 * Signing out used to clear the session cookie and nothing else, so the
 * browser stayed registered as one of that person's devices and kept
 * receiving their charging notifications. On a shared office computer that
 * means the next person to sit down is told when a colleague's car has
 * finished.
 *
 * Only the server's record of this device is dropped. The browser's own
 * subscription, and the person's choice on their account, are left alone: with
 * no row on the server nothing can reach this browser, and when they sign back
 * in the app re-sends the same subscription (push-client resyncOnce) so their
 * notifications come back without them having to find the switch again. An
 * earlier version unsubscribed the browser here too, which is why notifications
 * used to be off after every sign-in.
 *
 * The server cannot do this on its own: it has no way to know which endpoint
 * belongs to the session being ended. That is why this is a client component.
 *
 * Signing out must never be blocked by any of this. Every failure below is
 * swallowed and the form submits regardless: a person trying to leave a shared
 * machine has to be able to leave it, even if the push service is unreachable.
 */
export function SignOutButton() {
  const [busy, setBusy] = useState(false);

  async function signOut(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);

    try {
      if ("serviceWorker" in navigator && "PushManager" in window) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          // Tell the server first, while the session cookie is still valid.
          // After logoutAction runs, this request would be rejected as
          // unauthenticated and the row would survive.
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          }).catch(() => {});
        }
      }
    } catch {
      // Nothing here is worth keeping someone signed in over.
    }
    forgetRegistration();

    await logoutAction();
  }

  return (
    <form
      onSubmit={signOut}
      className="rise mt-5"
      style={{ "--index": 4 } as React.CSSProperties}
    >
      <button
        type="submit"
        disabled={busy}
        className="inline-flex w-full items-center justify-center rounded-[14px] border border-white/20 bg-white/5 px-5 py-3.5 text-[0.9375rem] font-medium text-white backdrop-blur-sm transition hover:bg-white/10 active:scale-[0.98] disabled:opacity-60"
      >
        {busy ? "Signing out…" : "Sign out"}
      </button>
    </form>
  );
}
