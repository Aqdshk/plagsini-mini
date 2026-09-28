"use client";

import { useState } from "react";

/**
 * Save the owner's DuitNow QR to the guest's photos.
 *
 * The QR is shown on the guest's own phone, and a phone cannot point its
 * camera at its own screen. Every Malaysian banking app can "scan from
 * gallery", so the guest needs the image in their photos.
 *
 * How to get it there differs by phone. On iPhone a download link saves to
 * Files, which banking apps do not read, so the share sheet is used instead:
 * it offers "Save Image", which goes to Photos. Android and desktop browsers
 * without file sharing get an ordinary download, which lands in the gallery.
 */
export function SaveQrButton({ dataUrl, reference }: { dataUrl: string; reference: string }) {
  const [state, setState] = useState<"idle" | "busy" | "saved" | "failed">("idle");

  const ext = /^data:image\/(png|jpeg|webp)/.exec(dataUrl)?.[1]?.replace("jpeg", "jpg") ?? "png";
  const filename = `DuitNow-QR-${reference}.${ext}`;

  async function save() {
    setState("busy");
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], filename, { type: blob.type });

      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "DuitNow QR" });
        setState("saved");
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setState("saved");
    } catch (e) {
      // Closing the share sheet without choosing anything is not a failure.
      setState(e instanceof DOMException && e.name === "AbortError" ? "idle" : "failed");
    }
  }

  return (
    <div className="mt-5">
      <button
        type="button"
        onClick={save}
        disabled={state === "busy"}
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
        {state === "busy" ? "Preparing…" : "Save QR to Photos"}
      </button>
      <p className="mt-2.5 text-[0.75rem] leading-[1.5] text-[var(--color-ink-muted)]">
        {state === "saved"
          ? "Saved. Open your banking app, choose Scan QR, then pick it from your gallery."
          : state === "failed"
            ? "Could not save it. Press and hold the QR above, then choose Save to Photos."
            : "Then open your banking app, choose Scan QR, and pick it from your gallery. You can also press and hold the QR to save it."}
      </p>
    </div>
  );
}
