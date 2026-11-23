import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/account-forms";
import { BrandBar, Card, PageTitle } from "@/components/ui";
import { getBay } from "@/lib/chargers";
import { getSettings } from "@/lib/settings";
import { getCurrentUser, safeNext } from "@/lib/users";

/** Create an account: username, phone, car plate and password. */
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string; pair?: string }> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getCurrentUser()) redirect(next);
  const [site, pairing] = await Promise.all([getSettings(), params.pair ? getBay(params.pair) : null]);

  return (
    <main className="app-panel mx-auto max-w-lg px-5 pb-16 pt-6">
      <BrandBar siteName={site.siteName} />
      <div className="mt-8">
        <PageTitle title="Create your account" />
        <p className="rise mt-2 text-[0.9375rem] text-[var(--color-ink-soft)]">
          {pairing
            ? `Create your account and ${pairing.name} is paired to it straight away.`
            : "Pair your charger and set your own price per kWh."}
        </p>
      </div>
      <Card index={2} className="mt-6 px-5 py-6">
        <RegisterForm next={next} pair={pairing?.id} />
      </Card>
    </main>
  );
}
