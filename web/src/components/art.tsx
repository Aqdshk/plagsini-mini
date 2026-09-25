/**
 * Flat vector illustrations, drawn for this app.
 *
 * Same visual language as the flat isometric sets that are everywhere in EV app
 * design: simple geometry, one accent colour doing the work, no gradients and
 * no outlines. Drawn here rather than pulled from a stock set so the palette is
 * exactly the app's own and there is no licence attached to a file nobody can
 * find again in a year.
 *
 * Every piece is decorative and marked aria-hidden. The screens carry their
 * meaning in text, so a screen reader loses nothing by skipping these.
 */

const INK = "var(--color-ink)";
const VOLT = "var(--color-volt)";
const DEEP = "var(--color-volt-deep)";
const SOFT = "var(--color-surface-sunken)";
const LINE = "var(--color-line)";

/** Car plugged into a charging post. The login and QR landing hero. */
export function CarCharging({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 180" className={className} aria-hidden role="presentation">
      {/* ground */}
      <ellipse cx="170" cy="158" rx="120" ry="12" fill={SOFT} />

      {/* charging post */}
      <rect x="28" y="52" width="34" height="86" rx="8" fill={INK} />
      <rect x="35" y="62" width="20" height="26" rx="4" fill={VOLT} />
      <path d="M46 68l-6 9h5l-1 7 6-9h-5l1-7Z" fill={INK} />
      <rect x="38" y="96" width="14" height="3" rx="1.5" fill="#ffffff" opacity="0.35" />
      <rect x="38" y="103" width="9" height="3" rx="1.5" fill="#ffffff" opacity="0.2" />

      {/* cable, post to car */}
      <path
        d="M62 118c22 0 18 24 40 24"
        stroke={DEEP}
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />

      {/* car body */}
      <path
        d="M112 142h150c9 0 16-7 16-16v-10c0-7-5-13-12-14l-24-4-20-20c-4-4-9-6-14-6h-52c-6 0-11 3-14 8l-14 22-12 3c-7 2-12 8-12 15v10c0 7 4 12 8 12Z"
        fill={INK}
      />
      {/* windows */}
      <path d="M150 76h30v26h-44l11-22c1-2 2-4 3-4Z" fill={VOLT} opacity="0.9" />
      <path d="M190 76h22c3 0 6 1 8 3l17 19v4h-47V76Z" fill={VOLT} opacity="0.65" />
      {/* charge port */}
      <rect x="106" y="112" width="10" height="12" rx="3" fill={VOLT} />
      {/* wheels */}
      <circle cx="152" cy="142" r="20" fill={INK} />
      <circle cx="152" cy="142" r="8" fill={SOFT} />
      <circle cx="244" cy="142" r="20" fill={INK} />
      <circle cx="244" cy="142" r="8" fill={SOFT} />
    </svg>
  );
}

/** Phone showing a live session, with a bolt. Used on the register screen. */
export function PhoneCharging({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 180" className={className} aria-hidden role="presentation">
      <ellipse cx="160" cy="162" rx="104" ry="10" fill={SOFT} />

      {/* phone */}
      <rect x="118" y="18" width="84" height="140" rx="14" fill={INK} />
      <rect x="126" y="30" width="68" height="116" rx="8" fill="#ffffff" />
      <rect x="150" y="23" width="20" height="3" rx="1.5" fill="#ffffff" opacity="0.3" />

      {/* ring on screen */}
      <circle cx="160" cy="72" r="24" fill="none" stroke={LINE} strokeWidth="6" />
      <path
        d="M160 48a24 24 0 0 1 20 37"
        fill="none"
        stroke={VOLT}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d="M162 60l-9 14h7l-2 11 9-14h-7l2-11Z" fill={INK} />

      {/* rows of readings */}
      <rect x="136" y="108" width="22" height="4" rx="2" fill={LINE} />
      <rect x="136" y="118" width="34" height="4" rx="2" fill={LINE} />
      <rect x="136" y="128" width="28" height="4" rx="2" fill={LINE} />
      <rect x="166" y="108" width="14" height="4" rx="2" fill={VOLT} />

      {/* energy marks */}
      <path d="M232 54l-10 15h8l-2 12 10-15h-8l2-12Z" fill={VOLT} />
      <path d="M74 92l-7 11h6l-2 9 8-11h-6l1-9Z" fill={DEEP} opacity="0.5" />
      <circle cx="248" cy="112" r="5" fill={SOFT} />
      <circle cx="62" cy="58" r="7" fill={SOFT} />
    </svg>
  );
}

/** Empty plug resting. For the history screen with nothing in it yet. */
export function IdlePlug({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 140" className={className} aria-hidden role="presentation">
      <ellipse cx="120" cy="122" rx="72" ry="9" fill={SOFT} />
      <path
        d="M120 118c-34 0-44-22-44-40"
        stroke={LINE}
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      <rect x="62" y="42" width="28" height="36" rx="9" fill={INK} />
      <rect x="70" y="30" width="4" height="14" rx="2" fill={LINE} />
      <rect x="79" y="30" width="4" height="14" rx="2" fill={LINE} />
      <circle cx="120" cy="118" r="6" fill={LINE} />
      <path d="M158 44l-8 12h7l-2 10 9-13h-7l1-9Z" fill={VOLT} opacity="0.4" />
    </svg>
  );
}

/** Disconnected cloud. For the offline screen. */
export function NoSignal({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 140" className={className} aria-hidden role="presentation">
      <ellipse cx="120" cy="120" rx="66" ry="9" fill={SOFT} />
      <path
        d="M86 92a22 22 0 0 1 3-44 30 30 0 0 1 56 8 20 20 0 0 1-3 36H86Z"
        fill={INK}
      />
      <path d="M74 34l92 76" stroke={VOLT} strokeWidth="6" strokeLinecap="round" />
      <circle cx="60" cy="102" r="5" fill={LINE} />
      <circle cx="180" cy="60" r="4" fill={LINE} />
    </svg>
  );
}
