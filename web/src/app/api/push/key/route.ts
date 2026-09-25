import { NextResponse } from "next/server";
import { getCurrentStaff } from "@/lib/auth";
import { vapidPublicKey } from "@/lib/push";

/**
 * The VAPID public key the browser needs in order to subscribe.
 *
 * Served rather than baked in at build time with NEXT_PUBLIC_. The image is
 * built once and run in more than one place, and a key compiled into the bundle
 * would be whichever environment happened to build it. Reading it per request
 * means rotating the keypair is a restart, not a rebuild.
 *
 * Public in the cryptographic sense, but still behind a login: there is no
 * reason to tell the open internet which push sender this deployment uses.
 */
export async function GET() {
  const me = await getCurrentStaff();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const key = vapidPublicKey();
  if (!key) {
    // A deployment with no keys is a normal state, not an error. The client
    // uses this to hide the toggle rather than to show a failure.
    return NextResponse.json({ enabled: false, key: null });
  }

  return NextResponse.json(
    { enabled: true, key },
    { headers: { "Cache-Control": "no-store" } },
  );
}
