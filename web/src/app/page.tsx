import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { Mascot } from "@/components/mascot";
import { StationScene } from "@/components/station-scene";
import { getCurrentStaff } from "@/lib/auth";
import { SITE_PLACE } from "@/lib/site";

/**
 * Sign-in.
 *
 * One photograph behind the whole page with the card floating over it, rather
 * than two panels side by side. That difference is the design: the card has to
 * sit on the image, not next to it.
 *
 * On a phone, which is where this app actually lives, the image becomes a
 * banner and the card sits below it. The feature strip and the mascot are
 * dropped there rather than squeezed, because someone standing at a bay
 * holding a cable is looking for the password field, not for three value
 * propositions and a cartoon.
 *
 * /hero.jpg is optional. The gradient under it is built to carry the page
 * alone, so a missing photograph costs atmosphere and breaks nothing.
 */

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function Feature({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex-1 border-r border-white/25 px-5 first:pl-0 last:border-r-0">
      <div className="text-[#2cff9b]">{icon}</div>
      <strong className="mt-2 block whitespace-pre-line text-[0.8125rem] font-semibold leading-[1.3] text-white">
        {title}
      </strong>
    </div>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  // Someone arriving from the home screen icon is almost always already signed
  // in; sending them straight on saves a pointless login screen.
  if (await getCurrentStaff()) redirect(next && next.startsWith("/") ? next : "/chargers");

  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";

  return (
    <main className="relative isolate min-h-dvh overflow-hidden bg-[#061b2a]">
      {/* Drawn scene underneath, photograph on top of it. The photograph wins
          wherever it loads; a missing or slow file falls back to the drawing
          rather than to a flat colour, and neither layer needs to know which
          of them the viewer is seeing. */}
      <StationScene className="absolute inset-0 -z-30 h-full w-full" />
      {/*
        Framed differently by screen shape.
        Large screens: cover, at 68% down, which keeps the charger and the car
        in the band a landscape panel crops out of a portrait photo.
        Phones: the card sits at the bottom now and covers the lower half, and
        the charger and car are on the ground, i.e. in the lower half. So the
        photo is enlarged and bottom-anchored, which lifts them into the gap
        between the headline and the card instead of behind the card.
      */}
      <div
        className="absolute inset-0 -z-20 bg-[length:auto_150%] bg-[position:12%_100%] bg-no-repeat lg:bg-cover lg:bg-[position:center_68%]"
        style={{ backgroundImage: "url('/hero.jpg')" }}
        aria-hidden
      />
      {/* Standing in for it when there is not, and deepening it when there is.
          Darker at the left, where the type sits, and clearing to the right so
          the card has something bright to float on. */}
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(130%_100%_at_85%_10%,rgba(44,255,155,0.13),transparent_55%),linear-gradient(100deg,rgba(3,22,38,0.9)_0%,rgba(3,22,38,0.58)_45%,rgba(3,22,38,0.12)_100%)]"
        aria-hidden
      />

      <div className="mx-auto grid min-h-dvh w-full max-w-[86rem] grid-cols-1 content-between items-center gap-y-0 lg:content-center px-5 py-6 [@media(max-height:780px)]:py-4 sm:px-8 sm:py-8 lg:grid-cols-[1fr_28rem] lg:gap-x-12 lg:px-12 lg:py-10">
        {/* ── Left: the story ──────────────────────────────────────────── */}
        <div className="flex flex-col text-white">
          {/* Brand */}
          <div className="flex items-center gap-3.5">
            <div className="flex h-[2.75rem] w-[2.75rem] shrink-0 items-center justify-center rounded-[14px] border border-white/25 bg-black/40 backdrop-blur-sm sm:h-[3.25rem] sm:w-[3.25rem] sm:rounded-[16px]">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="#2cff9b" />
              </svg>
            </div>
            <div>
              <h1 className="text-[1.375rem] font-bold tracking-[-0.03em] sm:text-[2rem]">
                HICOM <span className="text-[#2cff9b]">Charge</span>
              </h1>
              <p className="text-[0.8125rem] text-white/70 sm:text-[0.875rem]">Staff charging at {SITE_PLACE}.</p>
            </div>
          </div>

          {/* Headline */}
          <div className="mt-6 max-w-[34rem] [@media(max-height:780px)]:mt-4 sm:mt-10 lg:mt-14">
            <h2 className="text-[clamp(1.75rem,7vw,3.5rem)] font-bold leading-[1.06] tracking-[-0.04em]">
              Powering a
              <span className="block text-[#2cff9b]">
                Greener Tomorrow
                {/* The leaf from the mockup, riding the end of the line. */}
                <svg
                  className="ml-2 inline-block h-[0.7em] w-[0.7em] align-baseline"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden
                >
                  <path
                    d="M20 4c0 9-5.2 13-9.5 13A5.5 5.5 0 0 1 5 11.5C5 7 9.5 4 20 4Z"
                    fill="#2cff9b"
                  />
                  <path d="M4 20c1.5-4.5 4.5-7.8 8.5-10" stroke="#2cff9b" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </span>
            </h2>
            {/* The tagline is the first thing to go when the screen is short:
                it is the only copy here that says nothing a person needs in
                order to sign in. */}
            <p className="mt-3 text-[0.9375rem] leading-[1.55] text-white/75 [@media(max-height:780px)]:hidden sm:mt-4 sm:text-[1.125rem] lg:block">
              Charge smarter. Drive further.
              <br />
              Together for a cleaner planet.
            </p>
          </div>

          {/* Directly under the copy, as in the design. */}
          <div className="mt-8 hidden max-w-[30rem] sm:flex">
            <Feature
              icon={
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" {...stroke} />
                </svg>
              }
              title={"Fast\nCharging"}
            />
            <Feature
              icon={
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M12 3l7.5 3v5.5c0 4.4-3.1 8.2-7.5 9.5-4.4-1.3-7.5-5.1-7.5-9.5V6L12 3Z" {...stroke} />
                  <path d="m9 12 2.2 2.2L15.5 10" {...stroke} />
                </svg>
              }
              title={"Safe &\nSecure"}
            />
            <Feature
              icon={
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M20 4c0 9-5.2 13-9.5 13A5.5 5.5 0 0 1 5 11.5C5 7 9.5 4 20 4Z" {...stroke} />
                  <path d="M4 20c1.5-4.5 4.5-7.8 8.5-10" {...stroke} />
                </svg>
              }
              title={"Sustainable\nFuture"}
            />
          </div>

          {/* The handwritten line in the corner of the mockup. */}
          <p className="mt-12 hidden font-[family-name:var(--font-instrument-serif)] text-[1.75rem] italic leading-[1.15] text-white/85 lg:mt-auto lg:block">
            Good
            <br />
            things are
            <br />
            charged
            <span className="ml-2 not-italic text-[#2cff9b]">☺</span>
            <span className="mt-1 block h-[2px] w-[7.5rem] rounded-full bg-[#2cff9b]/70" />
          </p>
        </div>

        {/* ── Right: the card ──────────────────────────────────────────── */}
        <div className="relative mt-6 [@media(max-height:780px)]:mt-4 sm:mt-8 lg:mt-0">
          <div className="surface rounded-[24px] border border-white/60 bg-white/[0.92] p-5 shadow-[0_30px_80px_rgba(0,0,0,0.35)] backdrop-blur-md sm:rounded-[28px] sm:p-9">
            <div className="hidden text-[1.75rem] leading-none sm:block" aria-hidden>
              👋
            </div>

            <h2 className="text-[1.5rem] font-bold tracking-[-0.035em] text-[var(--color-ink)] sm:mt-3 sm:text-[2.125rem]">
              Welcome Back!
              <span className="ml-2 sm:hidden" aria-hidden>
                👋
              </span>
            </h2>

            {/* Same reasoning: the heading above already says this. */}
            <p className="mt-2 hidden text-[0.9375rem] leading-[1.45] text-[var(--color-ink-muted)] sm:block">
              {next
                ? "Sign in to start charging. It takes a moment, and only the once."
                : "Sign in to your HICOM Charge staff account."}
            </p>

            <LoginForm next={next} />

            <p className="mt-4 text-center text-[0.8125rem] text-[var(--color-ink-muted)] sm:hidden">
              First time here?{" "}
              <Link href={registerHref} className="font-bold text-[#08a978]">
                Register your vehicle
              </Link>
            </p>

            <div className="mt-7 mb-4 hidden items-center gap-3 text-[0.75rem] text-[var(--color-ink-muted)] sm:flex">
              <span className="h-px flex-1 bg-[var(--color-line)]" />
              First time here?
              <span className="h-px flex-1 bg-[var(--color-line)]" />
            </div>

            <Link
              href={registerHref}
              className="hidden items-center justify-center gap-2 text-[0.9375rem] font-bold text-[#08a978] transition hover:underline sm:flex"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M5 16.5h14M6.5 16.5v2M17.5 16.5v2" {...stroke} />
                <path d="M4.5 16.5 6 10.8A2 2 0 0 1 7.9 9.3h8.2a2 2 0 0 1 1.9 1.5l1.5 5.7" {...stroke} />
                <path d="M7.5 13.2h2M14.5 13.2h2" {...stroke} />
              </svg>
              Register your vehicle
            </Link>
          </div>

          <p className="mt-3 text-center text-[0.75rem] tracking-[0.02em] text-white/65 lg:text-left">
            Powered by <span className="font-semibold text-white/90">PlagSini</span>
          </p>

          {/* Tucked under the card's corner, as in the design. */}
          <Mascot className="pointer-events-none absolute -bottom-20 right-2 hidden w-[9.5rem] lg:block" />
        </div>
      </div>
    </main>
  );
}
