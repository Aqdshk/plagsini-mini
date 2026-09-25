import { ForecourtGlow } from "@/components/forecourt-glow";
import { UpdateWatcher } from "@/components/update-watcher";
import { buildId } from "@/lib/build-id";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/sw-register";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Plagsini Mini",
  description: "Scan, charge, pay after. EV charging at private properties.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Plagsini Mini",
    statusBarStyle: "default",
  },
  // iOS ignores the manifest's icons array and reads this instead.
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#f7f6f3",
  // Charging screens are held one-handed at a charger bay; lock the zoom so a
  // stray pinch doesn't strand someone on a half-scrolled page mid-session.
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} antialiased`}
      >
        <ForecourtGlow />
        {children}
        <ServiceWorkerRegister />
        <UpdateWatcher buildId={buildId()} />
      </body>
    </html>
  );
}
