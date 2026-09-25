/**
 * Browser side of Web Push, shared by the notification switch and the
 * re-registration that runs after sign-in.
 *
 * Browser-only: every function here touches navigator or window, so call them
 * from effects and event handlers, never during render.
 */

/**
 * The VAPID key travels as base64url; PushManager wants raw bytes.
 *
 * Backed by an explicit ArrayBuffer rather than letting the constructor pick,
 * because `applicationServerKey` is typed as a view over a plain ArrayBuffer
 * and a default Uint8Array is a view over ArrayBufferLike, which also admits
 * SharedArrayBuffer.
 */
function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
}

/** The server's public key, or null when push is switched off for this deployment. */
export async function serverKey(): Promise<string | null> {
  try {
    const res = await fetch("/api/push/key", { cache: "no-store" });
    if (!res.ok) return null;
    const body = await res.json();
    return body.enabled === true && typeof body.key === "string" ? body.key : null;
  } catch {
    return null;
  }
}

/** The signed-in person and whether they have notifications turned on. */
export async function accountOptIn(): Promise<{ optIn: boolean; staffId: number | null }> {
  try {
    const res = await fetch("/api/push/subscribe", { cache: "no-store" });
    if (!res.ok) return { optIn: false, staffId: null };
    const body = await res.json();
    return { optIn: body.optIn === true, staffId: typeof body.staffId === "number" ? body.staffId : null };
  } catch {
    return { optIn: false, staffId: null };
  }
}

/**
 * Make sure this browser is registered to the signed-in person.
 *
 * Reuses the browser's existing subscription when there is one. Signing out
 * leaves it in place for exactly this reason: re-sending an existing
 * subscription needs no permission prompt and no user gesture on any platform,
 * whereas creating a fresh one does on some. Throws on failure, so the switch
 * can say so.
 */
export async function register(key: string): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      // Required by every browser: a push must always be visible to the user.
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    }));

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  if (!res.ok) throw new Error("save failed");
}

/**
 * Turn notifications off for this account on this browser.
 *
 * Unlike signing out, this does unsubscribe the browser: the person asked for
 * silence, and a subscription left behind is one more thing that could ring.
 */
export async function unregister(): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  // Tell the server first. Unsubscribing locally while the row survives
  // would leave the server pushing into an address nobody reads. With no
  // subscription there is no row to drop, but the opt-out must still be
  // recorded, so a placeholder endpoint that matches nothing is sent.
  await fetch("/api/push/subscribe", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub?.endpoint ?? "https://invalid.invalid/", optOut: true }),
  });
  if (sub) await sub.unsubscribe().catch(() => {});
  registeredFor = null;
}

/**
 * Who this browser was last registered for in this page's lifetime.
 *
 * Signing out and back in does not reload the page here (both are server
 * actions followed by a client-side redirect), so module state outlives a
 * session. An earlier version remembered "done" per page load, and after
 * signing out and in it replayed the answer from before notifications were
 * turned on: the switch came back off and nothing was re-registered. Keying on
 * the person means a new sign-in, by the same person or another, is always
 * checked afresh.
 */
let registeredFor: number | null = null;
let inflight: Promise<boolean> | null = null;

/** Forget the registration, so the next resync registers again. Called on sign-out. */
export function forgetRegistration(): void {
  registeredFor = null;
}

/**
 * After sign-in: if this person had notifications on and the browser already
 * has permission, register this device again, silently.
 *
 * Concurrent callers (the tab bar and the switch mount together) share one
 * attempt. It never prompts: permission that was not already granted stays a
 * decision for the switch, inside a tap.
 */
export function resyncOnce(): Promise<boolean> {
  if (inflight) return inflight;
  inflight = (async () => {
    if (!pushSupported() || Notification.permission !== "granted") return false;
    const [key, account] = await Promise.all([serverKey(), accountOptIn()]);
    if (!key || !account.optIn || account.staffId === null) return false;
    if (registeredFor === account.staffId) return true;
    try {
      await register(key);
      registeredFor = account.staffId;
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
