import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pushSubscriptions, staff } from "@/db/schema";
import { getCurrentStaff } from "@/lib/auth";

/**
 * Register or drop one browser's push subscription.
 *
 * POST stores it, DELETE removes it. Both are scoped to the signed-in person,
 * so the endpoint can only ever attach a device to the account that is holding
 * the session cookie, never to a colleague's.
 *
 * Alongside the device row sits the person's choice, `staff.push_opt_in`. The
 * two come apart on purpose: signing out drops the device row, so a signed-out
 * browser hears nothing, but leaves the choice alone, so signing back in
 * re-registers the device without anyone having to find the switch again.
 * Only the switch itself (DELETE with `optOut`) turns the choice off.
 */

/** The caller's choice, read by the app after sign-in to re-register. */
export async function GET() {
  const me = await getCurrentStaff();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  // The id lets the browser tell one signed-in person from the next without a
  // page reload: signing out and in again is a client-side navigation in this
  // app, so anything the page remembers survives it.
  return NextResponse.json(
    { optIn: me.pushOptIn, staffId: me.id },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Endpoints are URLs from the push service; anything else is not one. */
function validEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1024) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

function validKey(value: unknown): value is string {
  // Base64url from the browser's own key generation. Bounded so a malformed
  // client cannot write an unbounded blob into the table.
  return typeof value === "string" && value.length > 0 && value.length <= 255;
}

export async function POST(req: Request) {
  const me = await getCurrentStaff();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON" }, { status: 400 });
  }

  const { endpoint, keys } = (body ?? {}) as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };

  if (!validEndpoint(endpoint) || !validKey(keys?.p256dh) || !validKey(keys?.auth)) {
    return NextResponse.json({ error: "Malformed subscription" }, { status: 400 });
  }

  // Truncated because this is only ever read by a human recognising a device
  // in a list, and a user agent string is attacker-controlled text.
  const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 255) || null;

  // A browser that resubscribes reports the same endpoint. Upserting on it
  // keeps one row per install instead of one per app launch, and reassigns the
  // device if a different colleague signs in on a shared phone.
  await db
    .insert(pushSubscriptions)
    .values({
      staffId: me.id,
      endpoint,
      p256dh: keys.p256dh as string,
      auth: keys.auth as string,
      userAgent,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        staffId: me.id,
        p256dh: keys.p256dh as string,
        auth: keys.auth as string,
        userAgent,
        failureCount: 0,
      },
    });

  if (!me.pushOptIn) {
    await db.update(staff).set({ pushOptIn: true }).where(eq(staff.id, me.id));
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const me = await getCurrentStaff();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON" }, { status: 400 });
  }

  const { endpoint, optOut } = (body ?? {}) as { endpoint?: unknown; optOut?: unknown };
  if (!validEndpoint(endpoint)) {
    return NextResponse.json({ error: "Malformed subscription" }, { status: 400 });
  }

  // Scoped to the caller: knowing an endpoint must not be enough to switch off
  // someone else's notifications.
  await db
    .delete(pushSubscriptions)
    .where(
      and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.staffId, me.id)),
    );

  // Turning the switch off is a decision about the account; signing out is not.
  if (optOut === true) {
    await db.update(staff).set({ pushOptIn: false }).where(eq(staff.id, me.id));
  }

  return NextResponse.json({ ok: true });
}
