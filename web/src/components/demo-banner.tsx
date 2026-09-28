/**
 * Says plainly that the readings are simulated.
 *
 * Shown on every screen carrying telemetry while no partner API key is set. The
 * failure this prevents is specific: a demo screenshot being passed around as a
 * real charging record. Better an ugly banner than a report nobody can trust.
 */
export function DemoBanner() {
  return (
    <div className="neu-inset-sm rise mt-6 rounded-[16px] px-4 py-3">
      <p className="text-[0.75rem] leading-[1.5] text-[var(--color-pending-ink)]">
        <span className="font-medium uppercase tracking-[0.08em]">Simulated</span>
        {"  "}
        No partner API key is configured, so these readings are generated, not
        from a real charger.
      </p>
    </div>
  );
}
