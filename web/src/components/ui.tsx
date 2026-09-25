import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { ChargerStatus } from "@/lib/data";
import { ArrowLeftIcon, BoltIcon, ClockIcon, UserIcon } from "@/components/icons";
import { PushResync } from "@/components/push-resync";

export function Card({
  children,
  className = "",
  index,
}: {
  children: ReactNode;
  className?: string;
  index?: number;
}) {
  return (
    <div
      className={`surface rise rounded-[20px] border border-white/70 bg-white/[0.93] shadow-[0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-md ${className}`}
      style={index !== undefined ? ({ "--index": index } as React.CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  className = "",
  ...rest
}: ComponentProps<"button"> & { variant?: "primary" | "ghost" | "danger" }) {
  const base =
    "inline-flex w-full items-center justify-center gap-2 rounded-[14px] px-5 py-3.5 text-[0.9375rem] font-medium transition active:scale-[0.98] disabled:bg-none disabled:bg-white/8 disabled:text-white/45 disabled:shadow-none disabled:hover:translate-y-0 disabled:hover:shadow-none disabled:active:scale-100";
  const tone = {
    primary:
      "bg-[linear-gradient(135deg,#08b981,#18cfa0)] font-bold text-white hover:-translate-y-0.5 hover:shadow-[0_10px_25px_rgba(8,185,129,0.3)]",
    ghost:
      "border border-white/20 bg-white/5 text-white backdrop-blur-sm hover:bg-white/10",
    // Outlined rather than filled. Stopping a charge is the main action on the
    // live screen, so it has to read as a real button, but it is also the one
    // action nobody should hit by accident while thumbing at a phone in a car
    // park. A border carries the weight; the fill only arrives on press.
    danger:
      "surface border border-[var(--color-fault-ink)]/35 bg-[var(--color-surface)] text-[var(--color-fault-ink)] hover:bg-[var(--color-fault)] active:bg-[var(--color-fault-ink)] active:text-white",
  }[variant];
  return (
    <button className={`${base} ${tone} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function StatusBadge({ status }: { status: ChargerStatus }) {
  const tone: Record<ChargerStatus, string> = {
    available: "bg-[var(--color-charging)] text-[var(--color-charging-ink)]",
    charging: "bg-[var(--color-idle)] text-[var(--color-idle-ink)]",
    preparing: "bg-[var(--color-pending)] text-[var(--color-pending-ink)]",
    suspended: "bg-[var(--color-pending)] text-[var(--color-pending-ink)]",
    finishing: "bg-[var(--color-idle)] text-[var(--color-idle-ink)]",
    // These two carry their colour outright rather than borrowing the ink
    // token. The same badge appears inside a card and directly on the dark
    // page ground, where the token resolves to white and would put white text
    // on a pale blue pill.
    reserved: "bg-[#e7edf5] text-[#55637a]",
    offline: "bg-[#e7edf5] text-[#55637a]",
    fault: "bg-[var(--color-fault)] text-[var(--color-fault-ink)]",
  };

  // Plain words, not protocol words. OCPP calls it "Preparing"; what the person
  // standing at the bay needs to know is that the cable is in and the charge
  // has not started yet.
  const label: Record<ChargerStatus, string> = {
    available: "Available",
    preparing: "Cable in, ready",
    charging: "In use",
    suspended: "Paused",
    finishing: "Finishing",
    reserved: "Reserved",
    offline: "Offline",
    fault: "Fault",
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[0.625rem] font-medium uppercase tracking-[0.08em] ${tone[status]}`}
    >
      {label[status]}
    </span>
  );
}

export function Field({
  label,
  hint,
  ...rest
}: ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="text-[0.8125rem] font-medium text-[var(--color-ink)]">{label}</span>
      <input
        className="mt-2 w-full rounded-[14px] border border-transparent bg-[var(--color-surface-sunken)] px-4 py-3.5 text-[0.9375rem] text-[var(--color-ink)] outline-none transition placeholder:text-[var(--color-ink-muted)]/60 focus:border-[#20c997] focus:bg-[var(--color-surface)] focus:shadow-[0_0_0_4px_rgba(32,201,151,0.1)]"
        {...rest}
      />
      {hint ? (
        <span className="mt-1.5 block text-[0.75rem] text-[var(--color-ink-muted)]">{hint}</span>
      ) : null}
    </label>
  );
}

export function PageTitle({
  eyebrow,
  title,
  back,
}: {
  eyebrow?: string;
  title: string;
  /** Where the arrow above the title goes. Labelled with the destination, so
   *  the arrow says where it leads rather than repeating the page's own name. */
  back?: { href: string; label: string };
}) {
  return (
    <header className="rise">
      {back ? (
        <Link
          href={back.href}
          className="mb-3 inline-flex items-center gap-2 text-[0.875rem] font-medium text-white/80 transition hover:text-white"
        >
          <ArrowLeftIcon size={17} className="text-[var(--color-volt)]" />
          {back.label}
        </Link>
      ) : null}
      {eyebrow ? (
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-[var(--color-volt)]">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="mt-1.5 text-[2.125rem] font-bold leading-[1.1] tracking-[-0.035em] text-[var(--color-ink)]">
        {title}
      </h1>
    </header>
  );
}

export function BottomNav({ active }: { active: "chargers" | "history" | "profile" }) {
  const items = [
    { key: "chargers", href: "/chargers", label: "Charge", Icon: BoltIcon },
    { key: "history", href: "/history", label: "History", Icon: ClockIcon },
    { key: "profile", href: "/profile", label: "Profile", Icon: UserIcon },
  ] as const;
  return (
    <>
      {/* Not navigation, but this bar is on every signed-in screen, which
          makes it the one place guaranteed to mount after a sign-in. */}
      <PushResync />
      <nav className="fixed inset-x-0 bottom-0 z-20 px-5 pb-[calc(env(safe-area-inset-bottom)+0.9rem)]">
        <div className="mx-auto flex max-w-lg rounded-[22px] border border-white/15 bg-[#0a2233]/75 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl">
          {items.map(({ key, href, label, Icon }) => {
            const on = active === key;
            return (
              <Link
                key={key}
                href={href}
                aria-current={on ? "page" : undefined}
                className={`relative flex flex-1 items-center justify-center gap-2 rounded-[16px] py-3 text-[0.8125rem] font-medium transition ${
                  on ? "bg-white/[0.06] text-white" : "text-white/55 hover:text-white/80"
                }`}
              >
                <Icon size={18} className={on ? "text-[var(--color-volt)]" : undefined} />
                {label}
                {on ? (
                  <span className="absolute bottom-1 h-[3px] w-9 rounded-full bg-[var(--color-volt)]" />
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
