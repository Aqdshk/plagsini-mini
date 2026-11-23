import Link from "next/link";
import { redirect } from "next/navigation";
import { UserLoginForm } from "@/components/account-forms";
import { BrandBar, Card, PageTitle } from "@/components/ui";
import { getBay } from "@/lib/chargers";
import { getSettings } from "@/lib/settings";
import { getCurrentUser, safeNext } from "@/lib/users";

/** Sign in for the people who charge. Admins use /admin/login. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; pair?: string }> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getCurrentUser()) redirect(next);
  const [site, pairing] = await Promise.all([getSettings(), params.pair ? getBay(params.pair) : null]);

  return (
    <main className="app-panel mx-auto max-w-lg px-5 pb-16 pt-6">
      <BrandBar siteName={site.siteName} />
      <div className="mt-8">
        <PageTitle title="Sign in" />
        <p className="rise mt-2 text-[0.9375rem] text-[var(--color-ink-soft)]">
          {pairing
            ? `Sign in and ${pairing.name} is paired to your account, if nobody has paired it yet.`
            : "Sign in to use your paired charger."}
        </p>
      </div>
      <Card index={2} className="mt-6 px-5 py-6">
        <UserLoginForm next={next} pair={pairing?.id} contactPhone={site.contactPhone} />
      </Card>
      <p className="mt-8 text-center text-[0.75rem] text-[var(--color-ink-muted)]">
        <Link href="/" className="underline underline-offset-4">Charge as a guest</Link>
        {" · "}
        <Link href="/admin/login" className="underline underline-offset-4">Admin login</Link>
      </p>
    </main>
  );
}
