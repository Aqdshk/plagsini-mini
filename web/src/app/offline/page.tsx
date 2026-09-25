import { NoSignal } from "@/components/art";
import { LogoMark } from "@/components/ui";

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
      <LogoMark size={44} />

      <NoSignal className="mt-6 w-full max-w-[220px]" />

      <h1 className="mt-2 text-[2rem] font-bold leading-[1.1] tracking-[-0.035em] text-[var(--color-ink)]">
        No connection
      </h1>
      <p className="mt-3 max-w-[300px] text-[0.9375rem] leading-[1.6] text-[var(--color-ink-muted)]">
        Plagsini Mini needs a signal to talk to the charger. Any session already
        running is unaffected and keeps charging.
      </p>

      <p className="mt-8 text-[0.8125rem] text-[var(--color-ink-muted)]">
        Move to where you have signal and try again.
      </p>
    </main>
  );
}
