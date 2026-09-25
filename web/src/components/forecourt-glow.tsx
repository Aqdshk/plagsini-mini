/**
 * The charger in the background photo, lit up.
 *
 * Soft light, not neon: diffuse bloom on the unit's light strip with a slow
 * sweep round it, one soft pulse of light travelling down the cable into the
 * car, and the car's charge port breathing green the way a charging car's port
 * LED does. Slow and quiet, so it reads as ambient light behind the screen
 * rather than something competing with it. A first version used hard outlines
 * and dashed pulses on the cable, which looked like a sign, not light.
 *
 * It has to sit exactly on the photo at any screen shape. The photo is a CSS
 * background with `cover` sizing at 88% across (globals.css, body::before), so
 * this box reproduces that arithmetic in container units: `cover` scales the
 * 1536 x 1024 image to max(width, 1.5 x height) wide, and the 88% position
 * puts 88% of the overflow to the left. Inside the box the SVG uses the
 * photo's own pixel coordinates, so every shape below is traced straight off
 * the image. Change the photo or its background-position and these numbers
 * must change with it.
 *
 * No SVG filters. Safari on iPhone repaints an animating, filtered SVG element
 * inside stale rectangles and clips the glow into a box (see soc-ring.tsx).
 * Softness here comes from stacking translucent strokes of falling width,
 * which approximates a blur and which Safari paints correctly.
 */

const STRIP = "M996 834 V492 Q996 470 1018 470 H1068 Q1090 470 1090 492 V834";
const CABLE =
  "M1096 599 C1106 640 1114 700 1120 760 C1126 812 1150 842 1188 840 C1240 838 1280 800 1306 740 C1320 710 1340 690 1376 684";

/** Every path is normalised to this length, so dash sizes are fractions of it. */
const LEN = 1000;

/** Stroke widths and opacities from the outer haze to the bright core. */
const BLOOM = [
  { w: 30, o: 0.05 },
  { w: 18, o: 0.09 },
  { w: 10, o: 0.16 },
  { w: 5, o: 0.32 },
];

type Layer = { w: number; o: number; len: number; color: string };

/**
 * A soft pulse of light travelling along a path.
 *
 * Built from several dashes of different lengths whose heads are kept level,
 * so the short bright core leads and the longer faint layers trail behind it:
 * a comet with a fading tail. Each layer's start and end offsets are shifted
 * by its own length, which is what keeps the heads together.
 */
function Comet({ d, className, layers }: { d: string; className: string; layers: Layer[] }) {
  const longest = Math.max(...layers.map((l) => l.len));
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {layers.map((l) => (
        <path
          key={`${l.w}-${l.len}`}
          className={className}
          d={d}
          pathLength={LEN}
          stroke={l.color}
          strokeWidth={l.w}
          strokeOpacity={l.o}
          strokeDasharray={`${l.len} ${LEN * 3}`}
          style={
            {
              "--from": `${l.len}`,
              "--to": `${l.len - (LEN + longest)}`,
            } as React.CSSProperties
          }
        />
      ))}
    </g>
  );
}

export function ForecourtGlow() {
  return (
    <div aria-hidden className="forecourt-glow pointer-events-none fixed inset-0 z-[-1] overflow-hidden print:hidden">
      <div className="forecourt-glow__frame">
        <svg viewBox="0 0 1536 1024" className="h-full w-full">
          <defs>
            <radialGradient id="fg-soft" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#8dffd0" stopOpacity="0.55" />
              <stop offset="40%" stopColor="#2cff9b" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#2cff9b" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="fg-port" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e6fff4" stopOpacity="0.9" />
              <stop offset="25%" stopColor="#5dffb8" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#2cff9b" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Light spilling onto the ground at the charger's foot. */}
          <ellipse className="fg-ambient" cx="1040" cy="848" rx="150" ry="26" fill="url(#fg-soft)" />

          {/* Screen: a soft bloom behind the bolt tile. */}
          <ellipse className="fg-screen" cx="1047" cy="532" rx="70" ry="84" fill="url(#fg-soft)" />

          {/* Light strip: a steady soft bloom... */}
          <g className="fg-ambient" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {BLOOM.map((b) => (
              <path key={b.w} d={STRIP} stroke="#2cff9b" strokeWidth={b.w} strokeOpacity={b.o} />
            ))}
          </g>
          {/* ...and a slow sweep of brighter light running round it. */}
          <Comet
            d={STRIP}
            className="fg-sweep"
            layers={[
              { w: 26, o: 0.08, len: 260, color: "#2cff9b" },
              { w: 12, o: 0.16, len: 170, color: "#5dffb8" },
              { w: 5, o: 0.45, len: 90, color: "#c9ffe6" },
            ]}
          />

          {/* Cable: faintly lit along its length, with one soft pulse of light
              travelling from the unit into the car. */}
          <g fill="none" strokeLinecap="round">
            <path d={CABLE} stroke="#2cff9b" strokeWidth={16} strokeOpacity={0.05} />
            <path d={CABLE} stroke="#2cff9b" strokeWidth={6} strokeOpacity={0.1} />
          </g>
          <Comet
            d={CABLE}
            className="fg-flow"
            layers={[
              { w: 30, o: 0.06, len: 300, color: "#2cff9b" },
              { w: 16, o: 0.12, len: 210, color: "#2cff9b" },
              { w: 8, o: 0.28, len: 130, color: "#5dffb8" },
              { w: 3.5, o: 0.8, len: 60, color: "#e6fff4" },
            ]}
          />

          {/* The car's charge port, breathing green while it charges. */}
          <circle className="fg-port" cx="1378" cy="684" r="30" fill="url(#fg-port)" />
        </svg>
      </div>
    </div>
  );
}
