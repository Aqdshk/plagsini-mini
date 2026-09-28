"use client";

import { useMemo, useState, useSyncExternalStore } from "react";

/**
 * Save the owner's DuitNow QR to the guest's photos.
 *
 * The QR is shown on the guest's own phone, and a phone cannot point its
 * camera at its own screen. Every Malaysian banking app can "scan from
 * gallery", so the guest needs the image in their photos.
 *
 * iPhone is the hard case. A download goes to Files, which banking apps do not
 * read, so on iPhone a download is never used: the share sheet is, because its
 * "Save Image" goes to Photos. Safari only opens the share sheet straight from
 * a tap, and an `await` between the tap and `navigator.share` can cost that,
 * so the file is prepared when the page loads and the tap shares it at once.
 * If sharing is not possible, the guest is told to press and hold the image,
 * which offers "Save to Photos" on every iPhone.
 *
 * Everywhere else it is an ordinary download: into Downloads on a laptop, into
 * the gallery on Android. Desktop Chrome can share files too, but a share sheet
 * on a laptop is the wrong answer to "save this", so only iPhone shares.
 */

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  // iPadOS reports itself as a Mac; the touch points give it away.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** A data: URL as a File, decoded in memory. Null if it is not base64 image data. */
function fileFromDataUrl(dataUrl: string, filename: string): File | null {
  const m = /^data:([^;,]+);base64,(.*)$/.exec(dataUrl);
  if (!m || typeof atob !== "function") return null;
  try {
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], filename, { type: m[1] });
  } catch {
    return null;
  }
}

type State = "idle" | "shared" | "downloaded" | "hold";

export function SaveQrButton({ dataUrl, reference }: { dataUrl: string; reference: string }) {
  // False on the server and during hydration, the real answer right after, so
  // the first render matches the HTML and the hint then switches if needed.
  const ios = useSyncExternalStore(
    () => () => {},
    isIos,
    () => false,
  );
  const [state, setState] = useState<State>("idle");

  const ext = /^data:image\/(png|jpeg|webp)/.exec(dataUrl)?.[1]?.replace("jpeg", "jpg") ?? "png";
  const filename = `DuitNow-QR-${reference}.${ext}`;

  // Ready before the tap, so the tap can go straight to the share sheet.
  // Decoded here rather than with fetch(dataUrl): the site's CSP allows
  // connect-src 'self' only, which blocks fetching a data: URL, and that is
  // exactly how this button sat disabled in production while working locally.
  const file = useMemo(() => fileFromDataUrl(dataUrl, filename), [dataUrl, filename]);

  function download(f: File) {
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setState("downloaded");
  }

  function save() {
    if (!file) return;
    if (!ios) {
      download(file);
      return;
    }

    const canShare = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
    if (canShare) {
      // No await before this line: it has to run inside the tap.
      navigator
        .share({ files: [file], title: "DuitNow QR" })
        .then(() => setState("shared"))
        .catch((e) => {
          if (e instanceof DOMException && e.name === "AbortError") return; // closed the sheet
          setState("hold");
        });
      return;
    }

    // A download on iPhone lands in Files, not Photos. Say what does work.
    setState("hold");
  }

  const hint: Record<State, string> = {
    idle: ios
      ? 'Tap, then choose "Save Image" (not "Save to Files"). Then open your banking app, choose Scan QR, and pick it from Photos.'
      : "Then open your banking app, choose Scan QR, and pick it from your gallery.",
    shared: ios
      ? 'If you chose "Save Image", it is in Photos. Open your banking app, choose Scan QR, and pick it from Photos.'
      : "Open your banking app, choose Scan QR, and pick it from your gallery.",
    downloaded: "Saved to Downloads. On a phone, open your banking app, choose Scan QR, and pick it from your gallery.",
    hold: 'Press and hold the QR image above, then choose "Save to Photos". Then scan it from Photos in your banking app.',
  };

  return (
    <div className="mt-5">
      <button
        type="button"
        onClick={save}
        disabled={!file}
        className="neu-sm neu-press inline-flex w-full items-center justify-center gap-2 rounded-[18px] px-5 py-3.5 text-[0.875rem] font-bold text-[var(--color-volt-deep)] disabled:opacity-60"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {ios ? "Save QR to Photos" : "Download QR"}
      </button>
      <p
        aria-live="polite"
        className={`mt-2.5 text-[0.75rem] leading-[1.5] ${
          state === "hold"
            ? "font-semibold text-[var(--color-pending-ink)]"
            : "text-[var(--color-ink-muted)]"
        }`}
      >
        {hint[state]}
      </p>
    </div>
  );
}
