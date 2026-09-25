import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emits .next/standalone with a self-contained server.js + only the node_modules
  // actually imported. Lets the Docker image stay small and, more importantly,
  // means this app runs on any bare VPS — no Vercel-specific runtime.
  output: "standalone",

  // The DuitNow QR upload goes through a server action, whose default body
  // limit is 1 MB. The action itself rejects images over 1 MB; this leaves
  // room for the form fields around it.
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },

  // The PWA service worker and manifest must never be cached stale, otherwise a
  // deploy can leave installed clients pinned to an old shell indefinitely.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};

export default nextConfig;
