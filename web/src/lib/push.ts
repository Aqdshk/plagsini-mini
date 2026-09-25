import "server-only";
import webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";

/**
 * Sending Web Push notifications.
 *
 * A push is not a message to a phone. It is a message to Google's or Apple's
 * push service, which forwards it to a browser that may be asleep, offline, or
 * uninstalled. Three consequences run through this file:
 *
 *   1. Delivery is never confirmed. Nothing here may be treated as proof that
 *      anyone was told anything.
 *   2. The payload is encrypted with keys the browser generated, so the push
 *      service relays it without being able to read it. That is what the
 *      p256dh and auth values on each row are for.
 *   3. Subscriptions die silently. A 404 or 410 is the push service saying the
 *      app is gone, and the row is deleted rather than retried.
 *
 * VAPID is how the push service knows the sender is us and not anyone who
 * scraped an endpoint. The private key must never leave the server; the public
 * key is handed to browsers on purpose.
 */

/** How many consecutive soft failures before a subscription is abandoned. */
const MAX_FAILURES = 5;

let configured: boolean | null = null;

/**
 * Whether push is usable at all.
 *
 * Absent keys are a normal state, not a fault: a fresh checkout has none, and
 * the rest of the app must keep working without them. Every caller checks this
 * rather than catching an exception, so "push is switched off" and "push broke"
 * stay distinguishable in the logs.
 */
export function pushEnabled(): boolean {
  if (configured !== null) return configured;

  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) {
    configured = false;
    return configured;
  }

  // A contactable sender is a VAPID requirement, and push services do reject
  // malformed ones. Falling back to a mailto keeps a missing variable from
  // turning into a rejection that looks like a key problem.
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@hicom.com.my";

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  } catch (err) {
    console.error("[push] VAPID keys present but rejected:", err);
    configured = false;
  }
  return configured;
}

export function vapidPublicKey(): string | null {
  return pushEnabled() ? (process.env.VAPID_PUBLIC_KEY?.trim() ?? null) : null;
}

export type PushMessage = {
  title: string;
  body: string;
  /** Where clicking the notification should land. Same-origin path. */
  url?: string;
  /**
   * Notifications sharing a tag replace each other instead of stacking. One
   * session produces one notification even if the watcher somehow fires twice.
   */
  tag?: string;
  /**
   * A wide picture under the text. Android and desktop Chrome show it when the
   * notification is expanded; iOS ignores it, so nothing may depend on it.
   */
  image?: string;
  /** Buttons under the notification, where the platform supports them. */
  actions?: { action: string; title: string }[];
};

/**
 * Deliver a message to every device one member of staff has registered.
 *
 * Returns how many endpoints accepted it, which is a count of push services
 * that took responsibility for the message, not of people who saw it.
 */
export async function sendToStaff(
  staffId: number,
  message: PushMessage,
): Promise<number> {
  if (!pushEnabled()) return 0;

  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.staffId, staffId));

  if (subs.length === 0) return 0;

  const payload = JSON.stringify(message);
  const dead: number[] = [];
  const failed: number[] = [];
  let delivered = 0;

  // Sequential on purpose. A person has one or two devices, so there is nothing
  // to win by parallelising, and a burst of simultaneous requests to the same
  // push service is the kind of thing that earns a rate limit.
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        payload,
        { TTL: 3600 },
      );
      delivered += 1;
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        // The push service is telling us this install no longer exists.
        // Keeping the row would mean retrying forever against a dead address.
        dead.push(sub.id);
      } else {
        failed.push(sub.id);
        console.error(`[push] send failed for subscription ${sub.id}:`, status ?? err);
      }
    }
  }

  if (dead.length > 0) {
    await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, dead));
  }

  if (failed.length > 0) {
    // Raise the counter, then drop anything that has failed too often. A device
    // that has been unreachable five times running is not coming back, and
    // every future send would otherwise wait on its timeout.
    for (const id of failed) {
      const [row] = await db
        .select({ n: pushSubscriptions.failureCount })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.id, id))
        .limit(1);
      const next = (row?.n ?? 0) + 1;
      if (next >= MAX_FAILURES) {
        await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, id));
      } else {
        await db
          .update(pushSubscriptions)
          .set({ failureCount: next })
          .where(eq(pushSubscriptions.id, id));
      }
    }
  }

  // A device that answered has proved itself; clear its history of failures so
  // one bad afternoon does not count towards a later eviction.
  if (delivered > 0 && failed.length === 0 && dead.length === 0) {
    await db
      .update(pushSubscriptions)
      .set({ failureCount: 0 })
      .where(eq(pushSubscriptions.staffId, staffId));
  }

  return delivered;
}
