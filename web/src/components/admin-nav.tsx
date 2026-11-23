import Link from "next/link";

/**
 * Header for the administration screens.
 *
 * These pages sit outside the bottom tab bar the rest of the app uses, so
 * without this they are a dead end: you can get in and then only get out by
 * editing the address bar. The back link comes first and is always to the app
 * proper, not to the previous admin page, because "back" here means "done
 * administering", not "undo one step".
 */

const TABS = [
  { key: "sessions", href: "/admin", label: "Sessions" },
  { key: "bays", href: "/admin/bays", label: "Chargers" },
  { key: "users", href: "/admin/users", label: "Users" },
  { key: "payment", href: "/admin/payment", label: "Payment" },
  { key: "qr", href: "/admin/qr", label: "QR" },
] as const;

export type AdminTab = (typeof TABS)[number]["key"];

export function AdminNav({ active }: { active: AdminTab }) {
  return (
    <div className="print:hidden">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-[var(--color-ink-muted)] transition hover:text-[var(--color-ink)]"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M15 18l-6-6 6-6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        App view
      </Link>

      <nav className="neu-inset mt-4 grid grid-cols-5 gap-1 rounded-[20px] p-1.5">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={active === t.key ? "page" : undefined}
            className={`rounded-[14px] px-1 py-2 text-center text-[0.6875rem] font-medium whitespace-nowrap transition sm:text-[0.8125rem] ${
              active === t.key
                ? "neu-sm text-[var(--color-volt-deep)] font-bold"
                : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
