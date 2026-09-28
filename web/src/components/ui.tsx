import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { ChargerStatus } from "@/lib/data";
import { ArrowLeftIcon } from "@/components/icons";

/**
 * The app's building blocks, in neumorphism: every surface is the page's own
 * colour, raised or sunk by light alone (see `.neu*` in globals.css). No
 * borders anywhere; an edge is a highlight and a shadow.
 */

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
      className={`surface rise neu rounded-[28px] ${className}`}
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
    "neu-press inline-flex w-full items-center justify-center gap-2 rounded-[20px] px-6 py-4 text-[0.9375rem] font-bold disabled:cursor-not-allowed disabled:neu-inset disabled:bg-none disabled:text-[var(--color-ink-muted)]";
  const tone = {
    // Filled, not just raised: in soft UI a raised button looks like any
    // card, so the one thing to press on a screen carries the accent.
    primary: "neu-accent",
    ghost: "neu-sm text-[var(--color-ink)]",
    // Raised with red ink rather than filled red: stopping is the main
    // action on the live screen, and also the one nobody should hit by
    // accident.
    danger: "neu text-[var(--color-fault-ink)]",
  }[variant];
  return (
    <button className={`${base} ${tone} ${className}`} {...rest}>
      {children}
    </button>
  );
}

const STATUS_TONE: Record<ChargerStatus, { ink: string; dot: string }> = {
  available: { ink: "text-[var(--color-charging-ink)]", dot: "bg-[#10b981]" },
  preparing: { ink: "text-[var(--color-volt-deep)]", dot: "bg-[var(--color-volt)] live-dot" },
  charging: { ink: "text-[var(--color-idle-ink)]", dot: "bg-[#3b82f6] live-dot" },
  suspended: { ink: "text-[var(--color-pending-ink)]", dot: "bg-[#d97706]" },
  finishing: { ink: "text-[var(--color-idle-ink)]", dot: "bg-[#64748b]" },
  reserved: { ink: "text-[var(--color-idle-ink)]", dot: "bg-[#64748b]" },
  offline: { ink: "text-[var(--color-ink-muted)]", dot: "bg-[#94a3b8]" },
  fault: { ink: "text-[var(--color-fault-ink)]", dot: "bg-[#ef4444]" },
};

// Plain words, not protocol words. OCPP calls it "Preparing"; what the person
// standing at the charger needs to know is that the cable is in.
const STATUS_LABEL: Record<ChargerStatus, string> = {
  available: "Available",
  preparing: "Cable in, ready",
  charging: "In use",
  suspended: "Paused",
  finishing: "Finishing",
  reserved: "Reserved",
  offline: "Offline",
  fault: "Fault",
};

export function StatusBadge({ status }: { status: ChargerStatus }) {
  const t = STATUS_TONE[status];
  return (
    <span
      className={`neu-sm inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.75rem] font-semibold ${t.ink}`}
    >
      <span className={`h-2 w-2 rounded-full ${t.dot}`} />
      {STATUS_LABEL[status]}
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
      <span className="text-[0.8125rem] font-semibold text-[var(--color-ink)]">{label}</span>
      <input
        className="neu-inset mt-2 w-full rounded-[16px] px-4 py-3.5 text-[0.9375rem] text-[var(--color-ink)] outline-none transition placeholder:text-[var(--color-ink-muted)]/70"
        {...rest}
      />
      {hint ? (
        <span className="mt-1.5 block text-[0.75rem] leading-[1.5] text-[var(--color-ink-muted)]">{hint}</span>
      ) : null}
    </label>
  );
}

/** Small uppercase label above a group. */
export function SectionLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={`text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-[var(--color-ink-muted)] ${className}`}
    >
      {children}
    </h2>
  );
}

/** The lightning mark, a raised disc with the bolt in the accent. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <span
      className="neu-sm inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="var(--color-volt)" />
      </svg>
    </span>
  );
}

/**
 * The strip across the top of every guest screen: the property's name, so a
 * guest always knows whose charger this is, and a slot on the right.
 */
export function BrandBar({ siteName, right }: { siteName: string; right?: ReactNode }) {
  return (
    <header className="rise flex items-center justify-between gap-3">
      <Link href="/" className="flex min-w-0 items-center gap-2.5">
        <LogoMark size={40} />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[0.9375rem] font-bold text-[var(--color-ink)]">{siteName}</span>
          {/* Until the owner names the property, the name already is
              "Plagsini Mini", and "Plagsini Mini by Plagsini Mini" reads
              like a bug. */}
          {siteName !== "Plagsini Mini" ? (
            <span className="block text-[0.6875rem] font-medium text-[var(--color-ink-muted)]">
              by Plagsini Mini
            </span>
          ) : null}
        </span>
      </Link>
      {right}
    </header>
  );
}

export function PageTitle({
  eyebrow,
  title,
  back,
}: {
  eyebrow?: string;
  title: string;
  back?: { href: string; label: string };
}) {
  return (
    <header className="rise">
      {back ? (
        <Link
          href={back.href}
          className="mb-3 inline-flex items-center gap-2 text-[0.875rem] font-medium text-[var(--color-ink-soft)] transition hover:text-[var(--color-ink)]"
        >
          <ArrowLeftIcon size={17} className="text-[var(--color-volt-deep)]" />
          {back.label}
        </Link>
      ) : null}
      {eyebrow ? (
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-[var(--color-volt-deep)]">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="mt-1 text-[2rem] font-extrabold leading-[1.1] tracking-[-0.03em] text-[var(--color-ink)]">
        {title}
      </h1>
    </header>
  );
}
