import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getCurrentAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { LogoMark } from "@/components/ui";

/** Owner sign-in. Guests never need this page. */
export default async function LoginPage() {
  if (await getCurrentAdmin()) redirect("/admin");
  const site = await getSettings();

  return (
    <main className="app-panel mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="rise text-center">
        <div className="flex justify-center"><LogoMark size={52} /></div>
        <p className="mt-4 text-[0.75rem] font-bold uppercase tracking-[0.16em] text-[var(--color-volt-deep)]">
          {site.siteName}
        </p>
        <h1 className="mt-2 text-[2rem] font-extrabold tracking-[-0.03em] text-[var(--color-ink)]">Owner login</h1>
      </div>
      <div className="surface rise mt-6 rounded-[28px] border border-[var(--color-line)] bg-[var(--color-surface)] p-6 shadow-[0_12px_32px_-12px_rgba(120,80,20,0.25)]">
        <LoginForm />
      </div>
    </main>
  );
}
