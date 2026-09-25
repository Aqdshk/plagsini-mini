/**
 * The little charger that waves at you from the corner of the sign-in screen.
 *
 * Drawn rather than imported, so it inherits the accent colour and stays sharp
 * at any size. It is the one piece of the design with no job to do, which is
 * exactly why it earns its place: everything else on this screen is a form.
 */
export function Mascot({ className }: { className?: string }) {
  const green = "#2cff9b";
  const line = { fill: "none", stroke: green, strokeWidth: 3, strokeLinecap: "round" as const };

  return (
    <div className={className} aria-hidden>
      <svg viewBox="0 0 190 150" className="h-auto w-full overflow-visible">
        {/* Speech bubble */}
        <g>
          <rect x="96" y="2" width="86" height="42" rx="21" fill="#ffffff" />
          <path d="M112 40 L104 52 L122 43 Z" fill="#ffffff" />
          <text
            x="139"
            y="20"
            textAnchor="middle"
            fill="#0f2b1e"
            style={{ fontSize: 14, fontWeight: 600 }}
          >
            Let&apos;s
          </text>
          <text
            x="139"
            y="35"
            textAnchor="middle"
            fill="#0f2b1e"
            style={{ fontSize: 14, fontWeight: 600 }}
          >
            charge!
          </text>
        </g>

        {/* Arms, drawn behind the body so they read as coming from underneath */}
        <path d="M34 92 C22 88 16 78 18 68" {...line} />
        <path d="M100 92 C112 86 118 74 115 62" {...line} />
        {/* The raised hand, mid-wave */}
        <path d="M113 60 l-5 -6 M115 60 l1 -8 M118 62 l6 -5" {...line} strokeWidth={2.6} />

        {/* Body */}
        <rect x="32" y="46" width="70" height="92" rx="18" fill="#12181c" stroke={green} strokeWidth={3} />
        {/* Screen */}
        <rect x="42" y="58" width="50" height="52" rx="11" fill="#0a1f16" stroke={green} strokeWidth={2} />

        {/* Bolt behind the face, the way a charger shows its status light */}
        <path d="M71 62 57 84h9l-1.6 12L78 74h-9l2-12Z" fill={green} opacity={0.9} />

        {/* Face */}
        <path d="M56 78 q3.5 4 7 0" {...line} strokeWidth={2.6} />
        <path d="M78 78 q3.5 4 7 0" {...line} strokeWidth={2.6} />
        <path d="M60 92 q7 8 14 0" {...line} strokeWidth={2.6} />

        {/* Cable, curling off to the side */}
        <path d="M102 116 C122 116 126 132 112 136" {...line} strokeWidth={2.6} />

        {/* Feet */}
        <path d="M48 138 v6 M86 138 v6" {...line} strokeWidth={3} />

        {/* Delight marks */}
        <path d="M14 46 l-7 -6 M20 36 l-2 -9 M30 30 l3 -8" {...line} strokeWidth={2.6} />
        <path d="M140 62 l8 5 M146 52 l9 1" {...line} strokeWidth={2.6} />
      </svg>
    </div>
  );
}
