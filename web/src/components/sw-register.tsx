"use client";

import { useEffect } from "react";

/**
 * Registers the service worker.
 *
 * Without this the manifest and sw.js are just files nobody asks for, and the
 * browser will not treat the site as installable at all. Registration is
 * deliberately deferred until after load so it never competes with the first
 * paint on a phone at a charging bay.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => {
        // A failed registration must not break the app: everything still works
        // online, it simply is not installable.
        console.error("Service worker registration failed", err);
      });
    };

    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}
