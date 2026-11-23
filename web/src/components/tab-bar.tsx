import Link from "next/link";

/** The bar along the bottom of the main screens: Account, Charge, History. */

export type Tab = "account" | "charge" | "history";

const TABS: { key: Tab; href: string; label: string; d: string }[] = [
  { key: "account", href: "/account", label: "Account", d: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0" },
  { key: "charge", href: "/", label: "Charge", d: "M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" },
  { key: "history", href: "/history", label: "History", d: "M3 12a9 9 0 1 0 3-6.7M3 4v4h4M12 7v5l3 2" },
];

export function TabBar({ active }: { active?: Tab }) {
  return (
    <>
      {/* Room at the end of the page so the bar never covers the last of it. */}
      <div aria-hidden className="h-24" />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 bg-[var(--color-canvas)] pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_16px_rgba(32,29,30,0.08)] print:hidden"
      >
        <ul className="mx-auto flex max-w-lg gap-2 px-4 py-2">
          {TABS.map((t) => {
            const on = t.key === active;
            return (
              <li key={t.key} className="flex-1">
                <Link
                  href={t.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 rounded-[16px] py-2 text-[0.6875rem] font-semibold ${
                    on ? "neu-inset-sm text-[var(--color-volt-deep)]" : "text-[var(--color-ink-muted)]"
                  }`}
                >
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path d={t.d} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
