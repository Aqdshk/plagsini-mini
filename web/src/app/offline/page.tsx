import { NoSignal } from "@/components/art";

/**
 * Shown when a navigation fails and the service worker has nothing fresher.
 *
 * Underground car parks are exactly where this app gets opened and exactly
 * where signal dies, so this page says what is still true offline rather than
 * pretending the app is broken.
 */
export default function OfflinePage() {
  return (
    <main className="app-panel mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-white/25 bg-black/40 backdrop-blur-sm">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="#2cff9b" />
        </svg>
      </div>

      <NoSignal className="mt-6 w-full max-w-[220px]" />

      <h1 className="mt-2 text-[2rem] font-bold leading-[1.1] tracking-[-0.035em] text-[var(--color-ink)]">
        No connection
      </h1>
      <p className="mt-3 max-w-[300px] text-[0.9375rem] leading-[1.6] text-[var(--color-ink-muted)]">
        HICOM Charge needs a signal to talk to the charger. Any session already
        running is unaffected and keeps charging.
      </p>

      <p className="mt-8 text-[0.8125rem] text-[var(--color-ink-muted)]">
        Move towards the car park entrance and try again.
      </p>
    </main>
  );
}
