import { UpdateWatcher } from "@/components/update-watcher";
import { buildId } from "@/lib/build-id";
import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/sw-register";
import "./globals.css";

// Rounder and friendlier than HICOM's Geist, which suits a home charger.
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });
const jbMono = JetBrains_Mono({ variable: "--font-jbmono", subsets: ["latin"] });

/**
 * Every screen reads the database (the owner's settings at the least), so
 * none can be prerendered at build time. Without this, `next build` tries to
 * render "/" statically, reaches for DATABASE_URL on a build machine that has
 * none, and fails.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plagsini Mini",
  description: "Scan, charge, pay after. EV charging at private properties.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Plagsini Mini",
    statusBarStyle: "default",
  },
  // iOS ignores the manifest's icons array and reads this instead. The ?v=
  // query makes browsers and installed apps fetch a changed icon.
  icons: {
    icon: "/icons/icon-192.png?v=2",
    apple: "/icons/apple-touch-icon.png?v=2",
  },
};

export const viewport: Viewport = {
  themeColor: "#e4e9f0",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${jakarta.variable} ${jbMono.variable} antialiased`}>
        {children}
        <ServiceWorkerRegister />
        <UpdateWatcher buildId={buildId()} />
      </body>
    </html>
  );
}
