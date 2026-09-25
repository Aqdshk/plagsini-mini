import { NextResponse } from "next/server";
import { buildId } from "@/lib/build-id";

/**
 * Which build is live right now.
 *
 * Public and tiny: it says nothing about anyone, and the app on a phone has to
 * be able to ask it before signing in as well as after. Never cached, or the
 * answer would be as stale as the app asking the question.
 */
export async function GET() {
  return NextResponse.json(
    { buildId: buildId() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
