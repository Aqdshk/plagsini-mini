import { AdminNav } from "@/components/admin-nav";
import { SettingsForm } from "@/components/settings-form";
import { Card, PageTitle } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export default async function PaymentSettingsPage() {
  await requireAdmin();
  const s = await getSettings();

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-2xl px-5 pb-20 pt-8">
      <PageTitle eyebrow="Administration" title="Payment" />
      <p className="rise mt-3 text-[0.875rem] text-[var(--color-ink-muted)]">
        What guests see on the receipt when their charge finishes. Prices per kWh are set on
        each charger.
      </p>
      <AdminNav active="payment" />
      <Card index={1} className="mt-8 p-5">
        <SettingsForm
          initial={{
            siteName: s.siteName,
            payeeName: s.payeeName,
            paymentNote: s.paymentNote,
            contactPhone: s.contactPhone,
            duitnowQr: s.duitnowQr,
          }}
        />
      </Card>
    </main>
  );
}
