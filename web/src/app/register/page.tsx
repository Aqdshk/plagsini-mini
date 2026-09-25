import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/register-form";
import { getCurrentStaff } from "@/lib/auth";
import { PageTitle } from "@/components/ui";

/**
 * The four fields HICOM asked for. All of it stays in HICOM's own database:
 * PlagSini receives only an opaque customer_id for its audit trail, so no staff
 * personal data crosses to the C Zero side.
 */
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const loginHref = next ? `/?next=${encodeURIComponent(next)}` : "/";
  if (await getCurrentStaff()) redirect("/chargers");

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-16 pt-8">
      <PageTitle eyebrow="Step 1 of 1" title="Register" />
      <p className="rise mt-3 text-[0.9375rem] text-[var(--color-ink-muted)]">
        Your plate number identifies the vehicle at the bay. It stays with HICOM
        and is never shared with the charging operator.
      </p>

      <div className="rise" style={{ "--index": 1 } as React.CSSProperties}>
        <RegisterForm next={next} />
      </div>

      <p
        className="rise mt-8 text-center text-[0.875rem] text-[var(--color-ink-muted)]"
        style={{ "--index": 2 } as React.CSSProperties}
      >
        Already registered?{" "}
        <Link href={loginHref} className="font-medium text-[var(--color-ink)] underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </main>
  );
}
