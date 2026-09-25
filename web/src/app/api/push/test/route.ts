import { NextResponse } from "next/server";
import { getCurrentStaff } from "@/lib/auth";
import { sendToStaff } from "@/lib/push";

/**
 * Send the caller a test notification.
 *
 * Push is the one feature nobody can verify by looking at the screen: it works
 * or it does not, minutes later, on a locked phone, and the failure modes are
 * silent. Without this, the only way to find out whether a particular iPhone
 * was ever going to buzz is to charge a car for an hour and see.
 *
 * Deliberately limited to the signed-in person. It cannot be aimed at anyone
 * else, so it is not a way to make a colleague's phone ring.
 */
export async function POST() {
  const me = await getCurrentStaff();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const sent = await sendToStaff(me.id, {
    title: "🔔 Charging alerts are on",
    body: "This is how you'll hear that your charge is done, even with the app closed.",
    url: "/profile",
    tag: "push-test",
    image: "/push/alerts-on.jpg",
    actions: [{ action: "dismiss", title: "Nice" }],
  });

  // A count of push services that accepted the message. It is not proof the
  // phone showed anything, and the wording the client renders says so.
  return NextResponse.json({ ok: true, sent });
}
