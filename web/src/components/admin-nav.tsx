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
  { key: "payment", href: "/admin/payment", label: "Payment" },
  { key: "qr", href: "/admin/qr", label: "QR codes" },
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
        Guest view
      </Link>

      <nav className="mt-4 flex gap-1 overflow-x-auto rounded-full border border-[var(--color-line)] surface bg-[var(--color-surface)] p-1">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={active === t.key ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 py-2 text-[0.8125rem] font-medium transition ${
              active === t.key
                ? "bg-[var(--color-volt)] text-[var(--color-ink)] font-bold"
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
