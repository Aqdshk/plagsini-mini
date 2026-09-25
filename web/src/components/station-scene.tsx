/**
 * The charging bay, drawn rather than photographed.
 *
 * A stand-in for /hero.jpg that is not trying to be a photograph. It is flat
 * and low on detail on purpose: it sits behind a dark gradient at a third of
 * its contrast, where shape and atmosphere are all that survive, and where a
 * half-detailed rendering would read as a failed photo rather than as a
 * deliberate illustration.
 *
 * It stays in the markup once a photograph exists. The photograph paints over
 * it, so a missing or slow-loading file falls back to this instead of to a
 * flat colour, and nothing has to know which of the two is showing.
 *
 * preserveAspectRatio="xMidYMax slice" behaves like background-size: cover
 * anchored to the bottom. Anchoring to the middle instead crops the ground
 * away on a wide panel and leaves the charger floating at eye level, which is
 * not how anyone photographs a forecourt.
 */
export function StationScene({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1200 900"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0a2f5e" />
          <stop offset="45%" stopColor="#1f6ea8" />
          <stop offset="78%" stopColor="#7fc4d8" />
          <stop offset="100%" stopColor="#bfe3d8" />
        </linearGradient>
        <linearGradient id="canopy" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#dfe8ee" />
          <stop offset="100%" stopColor="#9fb2c0" />
        </linearGradient>
        <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#bfe0ea" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#5f93ad" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="bolt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3ef2a0" />
          <stop offset="100%" stopColor="#17c47a" />
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2cff9b" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#2cff9b" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1200" height="900" fill="url(#sky)" />

      {/* Clouds. Overlapping circles rather than paths: at this blur and
          contrast the silhouette is the only thing that reads. */}
      <g fill="#ffffff" opacity="0.88">
        <g>
          <circle cx="880" cy="140" r="64" />
          <circle cx="950" cy="120" r="82" />
          <circle cx="1040" cy="150" r="66" />
          <circle cx="1120" cy="170" r="52" />
          <rect x="880" y="150" width="250" height="70" rx="35" />
        </g>
        <g opacity="0.6">
          <circle cx="210" cy="215" r="44" />
          <circle cx="265" cy="200" r="56" />
          <circle cx="330" cy="222" r="42" />
          <rect x="210" y="218" width="160" height="46" rx="23" />
        </g>
      </g>

      {/* Tree line, two depths so the canopy has some air behind it. */}
      <g fill="#2f7a4a" opacity="0.55">
        <circle cx="120" cy="470" r="110" />
        <circle cx="250" cy="440" r="128" />
        <circle cx="400" cy="480" r="100" />
        <circle cx="1080" cy="430" r="140" />
        <circle cx="940" cy="470" r="104" />
      </g>
      <g fill="#37934f">
        <circle cx="90" cy="520" r="96" />
        <circle cx="215" cy="500" r="112" />
        <circle cx="360" cy="535" r="88" />
        <circle cx="1130" cy="500" r="120" />
        <circle cx="1000" cy="528" r="92" />
      </g>

      {/* The station canopy, seen a little from the left. */}
      <g>
        <path d="M470 430 L1040 398 L1040 452 L470 486 Z" fill="url(#canopy)" />
        <path d="M470 486 L1040 452 L1040 470 L470 506 Z" fill="#7e94a4" />
        {/* Underside lights */}
        <g fill="#fff8d8" opacity="0.9">
          <rect x="560" y="470" width="120" height="9" rx="4.5" />
          <rect x="740" y="459" width="120" height="9" rx="4.5" />
          <rect x="900" y="450" width="110" height="9" rx="4.5" />
        </g>
        {/* Glazed frontage under it */}
        <rect x="620" y="470" width="420" height="215" fill="url(#glass)" />
        <g stroke="#e8f4f8" strokeWidth="3" opacity="0.5">
          <path d="M710 470v215M800 466v219M890 462v223M980 458v227" />
        </g>
        {/* Columns */}
        <rect x="486" y="470" width="20" height="215" fill="#8ea3b2" />
        <rect x="1030" y="452" width="22" height="233" fill="#7a8f9e" />
      </g>

      {/* Ground */}
      <rect x="0" y="672" width="1200" height="228" fill="#4b5560" />
      <rect x="0" y="672" width="1200" height="12" fill="#5c6874" />
      {/* Bay markings, angled to sit on the ground plane. */}
      <g fill="#2cff9b" opacity="0.5">
        <path d="M120 900 L210 720 L246 720 L156 900 Z" />
        <path d="M330 900 L420 720 L456 720 L366 900 Z" />
        <path d="M540 900 L630 720 L666 720 L576 900 Z" />
      </g>

      {/* Car, plugged in. A silhouette: at this contrast a detailed body would
          only turn to mud. */}
      <g>
        <ellipse cx="880" cy="806" rx="230" ry="26" fill="#222b33" opacity="0.45" />
        <path
          d="M690 780 q6-72 58-84 l50-52 q16-16 42-17 h96 q28 1 46 20 l54 54 q56 12 62 79 q2 22-20 22 H710 q-22 0-20-22Z"
          fill="#242c35"
        />
        <path
          d="M812 650 h92 q20 1 33 15 l40 44 h-214 l36-44 q8-14 13-15Z"
          fill="#4d5a66"
          opacity="0.85"
        />
        {/* Light bar */}
        <rect x="700" y="736" width="86" height="12" rx="6" fill="url(#bolt)" />
        <rect x="978" y="742" width="74" height="11" rx="5.5" fill="#1dd98a" opacity="0.8" />
        <circle cx="770" cy="792" r="30" fill="#141a20" />
        <circle cx="1000" cy="792" r="30" fill="#141a20" />
      </g>

      {/* Charger pillar */}
      <g>
        <ellipse cx="330" cy="812" rx="86" ry="18" fill="#222b33" opacity="0.4" />
        <rect x="256" y="500" width="150" height="312" rx="22" fill="#151c22" />
        <rect x="270" y="516" width="122" height="150" rx="14" fill="url(#bolt)" />
        <path d="M344 534 l-44 78 h30 l-6 46 l46-80 h-30 l4-44Z" fill="#ffffff" />
        <rect x="270" y="686" width="122" height="8" rx="4" fill="#2cff9b" opacity="0.55" />
        <rect x="270" y="704" width="80" height="8" rx="4" fill="#2cff9b" opacity="0.3" />
        {/* Cable reaching the car */}
        <path
          d="M406 700 q120 34 200 50 q60 12 84 24"
          fill="none"
          stroke="#2cff9b"
          strokeWidth="9"
          strokeLinecap="round"
          opacity="0.85"
        />
        <circle cx="330" cy="620" r="150" fill="url(#glow)" />
      </g>

      {/* Foreground planting, to give the frame a near edge. */}
      <g fill="#1f6b3c">
        <circle cx="70" cy="880" r="120" />
        <circle cx="210" cy="905" r="104" />
        <circle cx="1140" cy="878" r="126" />
        <circle cx="990" cy="908" r="96" />
      </g>
    </svg>
  );
}
