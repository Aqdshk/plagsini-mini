"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { PAYMENT_ENABLED } from "@/lib/payment";

/**
 * Download a charger's QR as a print-ready PNG.
 *
 * "Sticker" is the whole card at print resolution (1200 x 1650 px, about
 * 10 x 14 cm at 300 dpi): property, charger, the code, the price and the
 * pay-after line, so a print shop can use it as is. "QR only" is the bare code
 * at 1200 px for anyone laying out their own sticker.
 *
 * Drawn in the browser on a canvas rather than fetched from the server: the
 * site's CSP blocks fetching data: URLs (see the receipt's Save QR button),
 * and nothing here needs the server anyway.
 */

type Props = {
  url: string;
  siteName: string;
  chargerName: string;
  chargePointId: string;
  rate: string;
};

const INK = "#201d1e";
const MUTED = "#64748b";
const ACCENT = "#4a7a14";

function fileSafe(s: string) {
  return s.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "charger";
}

function save(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  }, "image/png");
}

/** Shrink the font until the text fits the width. */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
    s -= 2;
  } while (ctx.measureText(text).width > maxWidth && s > 20);
}

async function drawQrOnly(url: string): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  await QRCode.toCanvas(canvas, url, {
    width: 1200,
    margin: 4,
    errorCorrectionLevel: "H",
    color: { dark: "#000000", light: "#ffffff" },
  });
  return canvas;
}

async function drawSticker(p: Props): Promise<HTMLCanvasElement> {
  const W = 1200;
  const H = 1650;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Ground and a thin border to cut along.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  // Top band.
  ctx.fillStyle = ACCENT;
  ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = "#ffffff";
  fitText(ctx, "⚡ EV CHARGING", 800, 64, W - 120);
  ctx.fillText("⚡ EV CHARGING", W / 2, 100);

  // Property and charger.
  ctx.fillStyle = MUTED;
  fitText(ctx, p.siteName.toUpperCase(), 700, 40, W - 160);
  ctx.fillText(p.siteName.toUpperCase(), W / 2, 240);
  ctx.fillStyle = INK;
  fitText(ctx, p.chargerName, 800, 86, W - 120);
  ctx.fillText(p.chargerName, W / 2, 340);

  // The code.
  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, p.url, {
    width: 760,
    margin: 2,
    errorCorrectionLevel: "H",
    color: { dark: "#000000", light: "#ffffff" },
  });
  ctx.drawImage(qr, (W - 760) / 2, 400, 760, 760);

  // Instructions and price.
  ctx.fillStyle = INK;
  fitText(ctx, "Scan to start charging", 800, 60, W - 160);
  ctx.fillText("Scan to start charging", W / 2, 1250);

  ctx.fillStyle = ACCENT;
  fitText(ctx, `${p.rate} / kWh`, 800, 96, W - 160);
  ctx.fillText(`${p.rate} / kWh`, W / 2, 1375);

  if (PAYMENT_ENABLED) {
    ctx.fillStyle = MUTED;
    fitText(ctx, "Pay after charging by DuitNow QR", 600, 42, W - 160);
    ctx.fillText("Pay after charging by DuitNow QR", W / 2, 1450);
  }

  // The id, for whoever services the charger.
  ctx.fillStyle = "#94a3b8";
  ctx.font = `500 30px "JetBrains Mono", Consolas, monospace`;
  ctx.fillText(p.chargePointId, W / 2, 1560);
  ctx.font = `500 26px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
  ctx.fillText("Powered by PlagSini", W / 2, 1605);

  return canvas;
}

export function QrDownload(props: Props) {
  const [busy, setBusy] = useState<null | "sticker" | "qr">(null);
  const base = fileSafe(props.chargerName);

  async function run(kind: "sticker" | "qr") {
    setBusy(kind);
    try {
      // Wait for the page's fonts so the sticker is drawn in the app's typeface.
      await document.fonts?.ready;
      const canvas = kind === "sticker" ? await drawSticker(props) : await drawQrOnly(props.url);
      save(canvas, kind === "sticker" ? `${base}-sticker.png` : `${base}-qr.png`);
    } finally {
      setBusy(null);
    }
  }

  const btn =
    "neu-sm neu-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-[14px] px-3 py-2.5 text-[0.8125rem] font-bold disabled:opacity-60";

  return (
    <div className="mt-5 flex gap-3 print:hidden">
      <button type="button" onClick={() => run("sticker")} disabled={busy !== null} className={`${btn} text-[var(--color-volt-deep)]`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {busy === "sticker" ? "Preparing…" : "Download sticker"}
      </button>
      <button type="button" onClick={() => run("qr")} disabled={busy !== null} className={`${btn} text-[var(--color-ink-soft)]`}>
        {busy === "qr" ? "Preparing…" : "QR only"}
      </button>
    </div>
  );
}
