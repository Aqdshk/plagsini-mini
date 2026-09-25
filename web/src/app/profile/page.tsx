import { requireStaff } from "@/lib/auth";
import { BottomNav, Card, PageTitle } from "@/components/ui";
import { PushToggle } from "@/components/push-toggle";
import { SignOutButton } from "@/components/sign-out";

export default async function ProfilePage() {
  const me = await requireStaff();

  const rows = [
    { label: "Name", value: me.name },
    { label: "Plate", value: me.plate, mono: true },
    { label: "Email", value: me.email },
    { label: "Mobile", value: me.phone, mono: true },
  ];

  return (
    <main className="app-panel mx-auto min-h-dvh max-w-lg px-5 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] pt-8">
      <PageTitle back={{ href: "/chargers", label: "Charge" }} title="Profile" />

      <Card index={1} className="mt-6 divide-y divide-[var(--color-line)]">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4 px-5 py-3 sm:py-4">
            <span className="shrink-0 text-[0.8125rem] text-[var(--color-ink-muted)]">
              {row.label}
            </span>
            <span
              className={`truncate text-right text-[0.875rem] text-[var(--color-ink)] ${
                row.mono ? "font-[family-name:var(--font-geist-mono)]" : ""
              }`}
            >
              {row.value}
            </span>
          </div>
        ))}
        {me.role === "admin" ? (
          <div className="flex items-center justify-between gap-4 px-5 py-3 sm:py-4">
            <span className="text-[0.8125rem] text-[var(--color-ink-muted)]">Role</span>
            <a
              href="/admin"
              className="text-[0.875rem] font-medium text-[var(--color-ink)] underline underline-offset-4"
            >
              Admin, open report
            </a>
          </div>
        ) : null}
      </Card>

      <PushToggle />

      <SignOutButton />

      <BottomNav active="profile" />
    </main>
  );
}
