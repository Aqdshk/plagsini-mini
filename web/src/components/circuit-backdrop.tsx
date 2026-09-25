/**
 * Circuit-board backdrop for the live charging panel.
 *
 * Drawn here rather than taken from a stock texture, so it uses the app's own
 * green and carries no licence attached to a file nobody can find again.
 *
 * The whole thing is decorative and aria-hidden. It also has to stay out of the
 * way: the readings on top are the point of the screen, and a busy background
 * behind a number is the fastest way to make that number hard to read. Three
 * things keep it in its place. Traces sit at low opacity, the corners are
 * darkened by a vignette, and a soft dark disc sits under the ring so the
 * percentage always has quiet ground beneath it.
 *
 * Real boards route in straight runs with 45 degree turns and drop a pad at
 * each junction, so that is what these do; curves would read as decoration
 * rather than circuitry.
 */

const TRACE = "rgba(16, 185, 129, 0.8)";
const TRACE_DIM = "rgba(16, 185, 129, 0.38)";
const TRACE_COOL = "rgba(45, 212, 191, 0.52)";

/** Junction pad. Real boards put copper rings where a trace changes layer. */
function Pad({ x, y, r = 3.2, glow = false }: { x: number; y: number; r?: number; glow?: boolean }) {
  return (
    <g>
      {glow ? <circle cx={x} cy={y} r={r * 2.6} fill="rgba(16,185,129,0.16)" /> : null}
      <circle cx={x} cy={y} r={r} fill="none" stroke={TRACE} strokeWidth={1.1} />
      <circle cx={x} cy={y} r={r * 0.42} fill={glow ? "rgba(110,231,183,0.9)" : TRACE_DIM} />
    </g>
  );
}

export function CircuitBackdrop() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 400 560"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      role="presentation"
    >
      <defs>
        {/* Darkens the edges so traces fade out instead of stopping at a border. */}
        <radialGradient id="cb-vignette" cx="50%" cy="42%" r="72%">
          <stop offset="55%" stopColor="#14161a" stopOpacity="0" />
          <stop offset="100%" stopColor="#14161a" stopOpacity="0.92" />
        </radialGradient>

        {/* Quiet ground under the ring and the readout. */}
        <radialGradient id="cb-centre" cx="50%" cy="38%" r="34%">
          <stop offset="0%" stopColor="#14161a" stopOpacity="0.96" />
          <stop offset="70%" stopColor="#14161a" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#14161a" stopOpacity="0" />
        </radialGradient>

      </defs>

      {/* No background grid. It used to sit under everything, and its squares
          showed through the ring's glow as a faint box pattern behind the
          reading. The traces alone read as circuitry. */}

      <g fill="none" strokeLinecap="square" strokeWidth={1.4}>
        {/* Left bank */}
        <path d="M0 96h54l26-26h48" stroke={TRACE_DIM} />
        <path d="M0 130h38l22 22h44" stroke={TRACE} />
        <path d="M0 168h72" stroke={TRACE_COOL} />
        <path d="M0 210h30l24 24v46" stroke={TRACE_DIM} />
        <path d="M0 258h44l18-18h30" stroke={TRACE_COOL} />
        <path d="M0 352h58l28 28h36" stroke={TRACE_DIM} />
        <path d="M0 400h40v-34" stroke={TRACE} />
        <path d="M0 448h86l24 24h40" stroke={TRACE_DIM} />
        <path d="M0 500h64l20-20h52" stroke={TRACE_COOL} />

        {/* Right bank */}
        <path d="M400 88h-60l-24 24h-40" stroke={TRACE} />
        <path d="M400 124h-46" stroke={TRACE_DIM} />
        <path d="M400 162h-34l-26 26v40" stroke={TRACE_COOL} />
        <path d="M400 212h-70l-20-20h-28" stroke={TRACE_DIM} />
        <path d="M400 300h-52v40" stroke={TRACE_DIM} />
        <path d="M400 344h-30l-24 24h-46" stroke={TRACE} />
        <path d="M400 396h-64" stroke={TRACE_COOL} />
        <path d="M400 438h-42l-22 22h-48" stroke={TRACE_DIM} />
        <path d="M400 492h-76l-18-18h-34" stroke={TRACE_DIM} />

        {/* Vertical runs, the ones that tie the banks together */}
        <path d="M86 0v62" stroke={TRACE_DIM} />
        <path d="M132 560v-54l22-22" stroke={TRACE_DIM} />
        <path d="M268 560v-72" stroke={TRACE_COOL} />
        <path d="M316 0v48l-22 22" stroke={TRACE_DIM} />
      </g>

      {/* Component footprints, for texture at the corners */}
      <g stroke={TRACE_DIM} fill="none" strokeWidth={1.2}>
        <rect x="18" y="60" width="30" height="18" rx="2" />
        <rect x="352" y="252" width="30" height="44" rx="2" />
        <rect x="22" y="300" width="22" height="22" rx="2" />
        <rect x="330" y="514" width="44" height="20" rx="2" />
      </g>

      {/* Pads. A few are lit, as if current is sitting there. */}
      <Pad x={128} y={70} glow />
      <Pad x={104} y={152} />
      <Pad x={72} y={168} />
      <Pad x={54} y={280} glow />
      <Pad x={92} y={240} />
      <Pad x={122} y={380} />
      <Pad x={126} y={472} glow />
      <Pad x={136} y={480} r={2.4} />
      <Pad x={276} y={112} />
      <Pad x={290} y={228} glow />
      <Pad x={282} y={192} r={2.4} />
      <Pad x={348} y={340} />
      <Pad x={300} y={368} />
      <Pad x={336} y={396} glow />
      <Pad x={288} y={460} />
      <Pad x={272} y={474} r={2.4} />

      {/* Cool clusters. Small groups of teal dots, the way a real board looks
          where a dense package fans out. They sit off to the sides, well clear
          of the readout, and break up the green so the panel does not read as
          one flat colour. */}
      <g fill="rgba(56, 189, 248, 0.55)">
        {[
          [62, 118],
          [70, 126],
          [56, 132],
          [340, 168],
          [348, 176],
          [334, 182],
          [48, 418],
          [58, 426],
          [44, 432],
          [354, 434],
          [346, 442],
          [360, 448],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={2.1} />
        ))}
      </g>
      <g fill="rgba(56, 189, 248, 0.14)">
        {[
          [62, 126],
          [342, 176],
          [50, 426],
          [352, 442],
        ].map(([x, y]) => (
          <circle key={`h-${x}-${y}`} cx={x} cy={y} r={13} />
        ))}
      </g>

      <rect width="400" height="560" fill="url(#cb-vignette)" />
      <rect width="400" height="560" fill="url(#cb-centre)" />
    </svg>
  );
}
