"use client";

import { useEffect } from "react";
import { resyncOnce } from "@/lib/push-client";

/**
 * Re-registers this device for notifications after sign-in, if the person had
 * them on. Mounted in the bottom tab bar, which every signed-in staff screen
 * has, so it runs wherever someone lands after logging in. Renders nothing.
 */
export function PushResync() {
  useEffect(() => {
    void resyncOnce();
  }, []);
  return null;
}
