import { AdminNav } from "@/components/admin-nav";
import QRCode from "qrcode";
import { requireAdmin } from "@/lib/auth";
import { listBaysForAdmin } from "@/lib/chargers";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { rm } from "@/lib/money";
import { QrDownload } from "@/components/qr-download";

/**
 * Printable QR artwork, one card per bay.
 *
 * Each code encodes the bay's own landing page, so a driver scanning the
 * sticker at Bay A2 lands on Bay A2 and not on a list they have to search. The
 * codes are generated at request time rather than stored: if the app moves to a
 * different domain, reprinting is the whole migration.
 *
 * Error correction is set high because these end up on a concrete pillar in a
 * car park, where they get scuffed, splashed and partly covered.
 */
export default async function QrSheetPage() {
  await requireAdmin();
  const bays = (await listBaysForAdmin()).filter((b) => b.active);
  const site = await getSettings();

  const cards = await Promise.all(
    bays.map(async (b) => ({
      ...b,
      url: `${env.appBaseUrl}/c/${b.chargePointId}`,
      svg: await QRCode.toString(`${env.appBaseUrl}/c/${b.chargePointId}`, {
        type: "svg",
        errorCorrectionLevel: "H",
        margin: 1,
        color: { dark: "#111111", light: "#FFFFFF" },
      }),
    })),
  );

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-4xl px-5 pb-20 pt-8">
      <div className="print:hidden">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-[var(--color-volt-deep)]">
          Administration
        </p>
        <h1 className="mt-1.5 text-[2.125rem] font-bold leading-[1.1] tracking-[-0.035em] text-[var(--color-ink)]">
          QR codes
        </h1>
        <p className="mt-3 max-w-xl text-[0.875rem] text-[var(--color-ink-muted)]">
          One card per active charger. Print this page, cut along the cards and fix
          each one to its own charger. Scanning opens that bay directly, so the
          codes are not interchangeable.
        </p>
        <AdminNav active="qr" />
        <p className="mt-4 text-[0.8125rem] text-[var(--color-ink-muted)]">
          Codes point at {env.appBaseUrl}
        </p>
      </div>

      {bays.length === 0 ? (
        <p className="mt-10 text-[0.875rem] text-[var(--color-ink-muted)]">
          No active chargers to print.
        </p>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 print:grid-cols-2 print:gap-4">
          {cards.map((c) => (
            <div
              key={c.id}
              className="neu break-inside-avoid rounded-[28px] p-6 text-center print:border print:border-black print:bg-white print:shadow-none"
            >
              <div className="text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
                {site.siteName}
              </div>
              <div className="mt-2 font-sans font-bold text-[1.875rem] leading-none tracking-[-0.02em] text-[var(--color-ink)]">
                {c.name}
              </div>

              <div
                className="mx-auto mt-5 w-[200px] [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: c.svg }}
              />

              <div className="mt-4 text-[0.8125rem] font-medium text-[var(--color-ink)]">
                Scan to start charging
              </div>
              <div className="mt-2 text-[1.25rem] font-bold text-[var(--color-ink)]">
                {rm(c.ratePerKwh)} / kWh
              </div>
              <div className="mt-1 text-[0.6875rem] text-[var(--color-ink-muted)]">
                Pay after charging by DuitNow QR
              </div>
              <div className="mt-3 border-t border-[var(--color-line)] pt-3 font-mono text-[0.625rem] text-[var(--color-ink-muted)]">
                {c.chargePointId}
              </div>
              <QrDownload
                url={c.url}
                siteName={site.siteName}
                chargerName={c.name}
                chargePointId={c.chargePointId}
                rate={rm(c.ratePerKwh)}
              />
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
