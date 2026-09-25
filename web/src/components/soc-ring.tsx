/**
 * State of charge arc.
 *
 * SoC is optional on purpose: it only exists if the charger reports the SoC
 * measurand over OCPP MeterValues, and not every EV and charger pair does. When
 * it is absent the ring degrades to delivered energy rather than showing a
 * confident-looking zero, which would read as "battery empty".
 *
 * The centre carries the power figure as well as the percentage. Power is the
 * number that answers "is this actually working", and putting it inside the
 * ring means one glance from arm's length settles both questions. It also fills
 * a hole: a ring with a single number in it is mostly empty space.
 *
 * Drawn in a viewBox with no fixed pixel size, so it fills whatever width the
 * screen gives it, and the readout is SVG text so it stays centred at any size.
 */
const SIZE = 260;
const STROKE = 16;

/**
 * Empty margin between the ring and the edge of the viewBox.
 *
 * An SVG clips its own content at the viewBox boundary. With the ring drawn to
 * the very edge, the blurred halo spread past that boundary and was sliced off
 * against it: a straight vertical cut down one side, a straight horizontal cut
 * along the bottom. That, not the mask, is what kept looking square.
 *
 * The margin has to exceed the blur's reach, which is roughly three times the
 * filter's standard deviation.
 */
const PAD = 30;
const R = (SIZE - PAD * 2 - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

/** Centre. Everything inside is placed relative to this and to R. */
const C = SIZE / 2;

export function SocRing({
  soc,
  energyKwh,
  powerKw,
  live,
  waiting = false,
}: {
  soc: number | null;
  energyKwh: number;
  powerKw: number;
  /** False once telemetry goes stale, which stops the motion. */
  live: boolean;
  /**
   * The charge has begun but the charger has not reported anything yet.
   *
   * Worth saying outright. A charger reports on its own schedule, so the first
   * seconds of every session have no state of charge and no power, and the
   * dial has nothing to draw. Someone who has just pressed start and sees a
   * bare ring with a segment creeping round it reads a fault, not a wait.
   */
  waiting?: boolean;
}) {
  const pct = soc ?? 0;
  const dash = (pct / 100) * CIRCUMFERENCE;

  // Rounded because Math.cos and Math.sin are not bit-identical between Node
  // and a browser engine: the raw values differ in the last decimal place,
  // which React reports as a hydration mismatch on every render. Two decimals
  // is far below one pixel at any size this is drawn.
  const round = (n: number) => Math.round(n * 100) / 100;
  const angle = (pct / 100) * 2 * Math.PI - Math.PI / 2;
  const tipX = round(C + R * Math.cos(angle));
  const tipY = round(C + R * Math.sin(angle));

  // Matches the threshold in live-session: an exact 0 W means idle, and this
  // charger has been seen holding a steady 9 W with a real load on it. A 100 W
  // floor hid that entirely and left the dial dead while energy accumulated.
  const flowing = live && powerKw > 0.001;

  /**
   * A running session with nothing to draw an arc from.
   *
   * Two ways to reach it: the charger reports no state of charge (AC units
   * usually do not), or it reports one but the car is at the very start, so
   * the arc is too short to see. Add the moments before the first MeterValues
   * arrive, when power is still 0, and the dial sat completely grey while a
   * charge was genuinely running. That reads as a broken screen.
   *
   * So whenever a session is live and there is no arc, the ring keeps a slow
   * dim segment moving. It claims nothing: no number, no fill. It only says
   * the session is still there.
   */
  const noArc = soc === null || pct <= 2;
  const idle = live && noArc && !flowing;

  // Length of the travelling highlight, and how far it travels.
  //
  // With a dash pattern of `sweepLen gap` at offset o, the lit span runs from
  // -o to -o + sweepLen. Starting at o = 0 puts it at the base of the arc; the
  // leading edge lands exactly on the tip when o = sweepLen - dash. Animating
  // to -dash instead, as this first did, overshoots by a whole segment: the
  // light ran past the tip, was clipped away by the mask, and only came back
  // when the loop restarted, which is what read as it vanishing halfway.
  // A short segment with a long way to go.
  //
  // Two earlier versions of this failed for different reasons. min(64, dash)
  // made a short arc produce a segment as long as the arc itself, so the travel
  // distance was zero and the light never moved. Half the arc moved, but a
  // highlight covering half the ring reads as a bright region sitting there
  // rather than something travelling across it. A third of the arc, capped, is
  // short enough to be seen moving and long enough to look like light.
  const sweepLen = Math.min(44, dash * 0.32);
  const sweepTo = round(sweepLen - dash);

  const label =
    soc !== null
      ? `State of charge ${Math.round(soc)} percent, drawing ${powerKw.toFixed(1)} kilowatts`
      : `${energyKwh.toFixed(1)} kilowatt hours delivered, state of charge not reported`;

  const showTip = soc !== null && pct > 2;

  return (
    <div className="relative mx-auto w-full max-w-[16rem]" role="img" aria-label={label}>
      {/*
        Glow layer. A second SVG under the ring, blurred by CSS as one image.

        This used to be an SVG filter (feGaussianBlur) on each glowing element,
        with a mask on the travelling light. Safari on iPhone repaints a
        filtered SVG element that is animating inside rectangles it does not
        recompute correctly, so the moving glow was cut off along straight
        edges, the "box" people kept seeing around the arc. No filter region,
        filterUnits or padding setting fixed it, because the clip is Safari's
        repaint rectangle, not anything in the markup.

        A CSS blur on a whole element is composited as a layer and has no such
        rectangles. So everything that glows is drawn sharp here, and the layer
        as a whole is blurred. The mask went at the same time: the travelling
        light's dash is arranged to stay inside the filled arc on its own (see
        sweepTo), so there was nothing left for the mask to trim.
      */}
      {flowing || idle ? (
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="pointer-events-none absolute inset-0 h-full w-full [filter:blur(7px)]"
          aria-hidden
        >
          <g transform={`rotate(-90 ${C} ${C})`}>
            {noArc ? (
              <circle
                className={idle ? "flow-spin-idle" : "flow-halo"}
                cx={C}
                cy={C}
                r={R}
                fill="none"
                stroke="var(--color-volt)"
                strokeWidth={STROKE + 4}
                strokeLinecap="round"
                strokeDasharray={`${round(CIRCUMFERENCE * 0.16)} ${round(CIRCUMFERENCE)}`}
                style={{ "--flow": `${round(-CIRCUMFERENCE)}px` } as React.CSSProperties}
              />
            ) : (
              <>
                <circle
                  className="arc-glow"
                  cx={C}
                  cy={C}
                  r={R}
                  fill="none"
                  stroke="var(--color-volt)"
                  strokeWidth={STROKE + 4}
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${CIRCUMFERENCE}`}
                />
                <circle
                  className="arc-sweep"
                  cx={C}
                  cy={C}
                  r={R}
                  fill="none"
                  stroke="var(--color-volt)"
                  strokeWidth={STROKE + 6}
                  strokeLinecap="round"
                  strokeDasharray={`${round(sweepLen)} ${CIRCUMFERENCE}`}
                  opacity={0.85}
                  style={{ "--sweep": `${sweepTo}px` } as React.CSSProperties}
                />
              </>
            )}
          </g>
          {showTip ? (
            <circle className="arc-glow" cx={tipX} cy={tipY} r={STROKE / 2 + 3} fill="var(--color-volt)" />
          ) : null}
        </svg>
      ) : null}

      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="relative block h-auto w-full" aria-hidden>
        <defs>
          <linearGradient id="arc" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--color-volt-deep)" />
            <stop offset="100%" stopColor="var(--color-volt)" />
          </linearGradient>
        </defs>

        {/* Track */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={STROKE} />

        {/*
          Flow ring, for a charger that reports no state of charge.
          AC units commonly send power, current and voltage but never SoC, and
          this one has sent it zero times in 6,363 readings. Without SoC there is
          no arc to fill and the whole dial sat dead while a car was drawing, so
          the screen looked broken rather than merely uninformed.

          A segment travelling the full circle instead. It deliberately carries
          no number and never fills: it says energy is moving, which is true and
          measured, and claims nothing about how full the battery is, which is
          not knowable here.
        */}
        {noArc && (flowing || idle) ? (
          <g
            transform={`rotate(-90 ${C} ${C})`}
            style={{ "--flow": `${round(-CIRCUMFERENCE)}px` } as React.CSSProperties}
          >
            <circle
              className={idle ? "flow-spin-idle" : "flow-spin"}
              cx={C}
              cy={C}
              r={R}
              fill="none"
              stroke="var(--color-volt)"
              strokeWidth={STROKE - 6}
              strokeLinecap="round"
              strokeDasharray={`${round(CIRCUMFERENCE * 0.16)} ${round(CIRCUMFERENCE)}`}
              opacity={idle ? 0.4 : 1}
            />
          </g>
        ) : null}

        {soc !== null ? (
          <g transform={`rotate(-90 ${C} ${C})`}>
            <circle
              cx={C}
              cy={C}
              r={R}
              fill="none"
              stroke="url(#arc)"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${dash} ${CIRCUMFERENCE}`}
              style={{ transition: "stroke-dasharray 900ms cubic-bezier(0.16,1,0.3,1)" }}
            />

            {/* Light rising up the green, from the base of the arc to the
                marker at its leading edge. A pale sharp core on the arc, with
                its blurred twin in the glow layer underneath doing the halo. */}
            {flowing ? (
              <circle
                className="arc-sweep"
                cx={C}
                cy={C}
                r={R}
                fill="none"
                stroke="#c9ffe6"
                strokeWidth={STROKE - 8}
                strokeLinecap="round"
                strokeDasharray={`${round(sweepLen)} ${CIRCUMFERENCE}`}
                opacity={0.55}
                style={{ "--sweep": `${sweepTo}px` } as React.CSSProperties}
              />
            ) : null}
          </g>
        ) : null}

        {/* Leading edge of the arc, so the eye lands on where the charge has
            reached. Its halo is in the glow layer. */}
        {showTip ? <circle cx={tipX} cy={tipY} r={STROKE / 2 - 4} fill="#ffffff" /> : null}

        {soc !== null ? (
          <>
            <text
              x={C}
              y={C - 5}
              textAnchor="middle"
              fill="#ffffff"
              className="tnum font-[family-name:var(--font-geist-mono)]"
              style={{ fontSize: 62, letterSpacing: -2.4 }}
            >
              {Math.round(soc)}
              <tspan fill="rgba(255,255,255,0.4)" style={{ fontSize: 23, letterSpacing: 0 }}>
                %
              </tspan>
            </text>
            <text
              x={C}
              y={C + 23}
              textAnchor="middle"
              fill="rgba(255,255,255,0.35)"
              style={{ fontSize: 11, letterSpacing: 1.8 }}
            >
              STATE OF CHARGE
            </text>
            <line
              x1={C - 30}
              y1={C + 37}
              x2={C + 30}
              y2={C + 37}
              stroke="rgba(255,255,255,0.12)"
              strokeWidth={1}
            />
            <text
              x={C}
              y={C + 58}
              textAnchor="middle"
              fill={flowing ? "var(--color-volt)" : "rgba(255,255,255,0.4)"}
              className="tnum font-[family-name:var(--font-geist-mono)]"
              style={{ fontSize: 19 }}
            >
              {powerKw < 1 ? Math.round(powerKw * 1000) : powerKw.toFixed(1)}
              <tspan fill="rgba(255,255,255,0.35)" style={{ fontSize: 12 }}>
                {" "}
                {powerKw < 1 ? "W" : "kW"}
              </tspan>
            </text>
          </>
        ) : (
          <>
            <text
              x={C}
              y={C + 2}
              textAnchor="middle"
              fill="#ffffff"
              className="tnum font-[family-name:var(--font-geist-mono)]"
              style={{ fontSize: 52, letterSpacing: -1.8 }}
            >
              {energyKwh.toFixed(1)}
              <tspan fill="rgba(255,255,255,0.4)" style={{ fontSize: 20, letterSpacing: 0 }}>
                {" "}
                kWh
              </tspan>
            </text>
            <text
              x={C}
              y={C + 34}
              textAnchor="middle"
              fill="rgba(255,255,255,0.35)"
              style={{ fontSize: 11, letterSpacing: 1.8 }}
            >
              {waiting ? "WAITING FOR CHARGER" : "SOC NOT REPORTED"}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
