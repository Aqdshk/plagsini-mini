import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { ChargerStatus } from "@/lib/data";
import { ArrowLeftIcon } from "@/components/icons";

/**
 * The app's building blocks.
 *
 * Plain white cards on a cream ground with a hairline border and a soft warm
 * shadow. No glass, no blur, no photograph: the structure comes from the
 * cards, and the one colour that means anything is amber.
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
      className={`surface rise rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] shadow-[0_1px_2px_rgba(28,25,23,0.04),0_12px_32px_-12px_rgba(120,80,20,0.18)] ${className}`}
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
    "inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-[0.9375rem] font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-sunken)] disabled:text-[var(--color-ink-muted)] disabled:shadow-none disabled:active:scale-100";
  const tone = {
    // Dark ink on amber: white on #f59e0b fails contrast, stone does not.
    primary:
      "bg-[var(--color-volt)] text-[var(--color-ink)] shadow-[0_8px_20px_-6px_rgba(245,158,11,0.6)] hover:bg-[#fbb024]",
    ghost:
      "border border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-surface-sunken)]",
    // Outlined rather than filled: stopping is the main action on the live
    // screen, and also the one nobody should hit by accident.
    danger:
      "border-2 border-[var(--color-fault-ink)]/30 bg-[var(--color-surface)] text-[var(--color-fault-ink)] hover:bg-[var(--color-fault)] active:bg-[var(--color-fault-ink)] active:text-white",
  }[variant];
  return (
    <button className={`${base} ${tone} ${className}`} {...rest}>
      {children}
    </button>
  );
}

const STATUS_TONE: Record<ChargerStatus, { pill: string; dot: string }> = {
  available: { pill: "bg-[var(--color-charging)] text-[var(--color-charging-ink)]", dot: "bg-[#22c55e]" },
  preparing: { pill: "bg-[var(--color-volt-soft)] text-[var(--color-volt-deep)]", dot: "bg-[var(--color-volt)] live-dot" },
  charging: { pill: "bg-[var(--color-idle)] text-[var(--color-idle-ink)]", dot: "bg-[#3b82f6] live-dot" },
  suspended: { pill: "bg-[var(--color-pending)] text-[var(--color-pending-ink)]", dot: "bg-[#d97706]" },
  finishing: { pill: "bg-[var(--color-idle)] text-[var(--color-idle-ink)]", dot: "bg-[#64748b]" },
  reserved: { pill: "bg-[var(--color-idle)] text-[var(--color-idle-ink)]", dot: "bg-[#64748b]" },
  offline: { pill: "bg-[var(--color-surface-sunken)] text-[var(--color-ink-muted)]", dot: "bg-[#a8a29e]" },
  fault: { pill: "bg-[var(--color-fault)] text-[var(--color-fault-ink)]", dot: "bg-[#ef4444]" },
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
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[0.75rem] font-semibold ${t.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />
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
        className="mt-1.5 w-full rounded-[14px] border border-[var(--color-line)] bg-[var(--color-canvas)] px-4 py-3.5 text-[0.9375rem] text-[var(--color-ink)] outline-none transition placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-volt)] focus:bg-[var(--color-surface)] focus:shadow-[0_0_0_4px_rgba(245,158,11,0.15)]"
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

/** The lightning mark in its amber tile. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[30%] bg-[var(--color-volt)] shadow-[0_6px_14px_-4px_rgba(245,158,11,0.7)]"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="#1c1917" />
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
        <LogoMark size={34} />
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
