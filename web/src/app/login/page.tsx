import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getCurrentAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

/** Owner sign-in. Guests never need this page. */
export default async function LoginPage() {
  if (await getCurrentAdmin()) redirect("/admin");
  const site = await getSettings();

  return (
    <main className="app-panel mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="rise text-center">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-[var(--color-volt)]">
          {site.siteName}
        </p>
        <h1 className="mt-2 text-[2rem] font-bold tracking-[-0.035em] text-[var(--color-ink)]">Owner login</h1>
      </div>
      <div className="surface rise mt-6 rounded-[24px] border border-white/60 bg-white/[0.93] p-6 shadow-[0_30px_80px_rgba(0,0,0,0.35)]">
        <LoginForm />
      </div>
    </main>
  );
}
