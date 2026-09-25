"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { loginAction, type FormState } from "@/app/actions/auth";

/**
 * Sign-in, styled as a card rather than reusing the app's plain Field.
 *
 * The rest of the app is deliberately quiet: hairlines, small type, no colour
 * unless it means something. This one screen is the exception, because it is
 * what a member of staff sees before they have any reason to care, and what
 * gets screenshotted into a slide when this is shown to HICOM.
 */

function Icon({ d }: { d: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

const MAIL = "M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9Zm0 .5 9 6 9-6";
const LOCK = "M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13A1.5 1.5 0 0 1 20 12.5v7A1.5 1.5 0 0 1 18.5 21h-13A1.5 1.5 0 0 1 4 19.5v-7A1.5 1.5 0 0 1 5.5 11Z";
const EYE = "M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Zm10 2.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z";
const EYE_OFF = "M3 3l18 18M10.6 6.1A8.9 8.9 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.4 4M6.3 8.3A16.7 16.7 0 0 0 2 12s3.6 6.5 10 6.5a9.9 9.9 0 0 0 3.6-.65M9.9 9.9a2.6 2.6 0 0 0 3.7 3.7";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="mt-3 flex h-[3rem] w-full items-center justify-center gap-3 rounded-[15px] sm:mt-7 sm:h-[3.4rem] bg-[linear-gradient(135deg,#08b981,#18cfa0)] text-[1rem] font-bold text-white transition hover:-translate-y-0.5 hover:shadow-[0_10px_25px_rgba(8,185,129,0.3)] active:translate-y-0 disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none"
    >
      {pending ? (
        "Signing in…"
      ) : (
        <>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" fill="currentColor" />
          </svg>
          Sign in
          <span aria-hidden>→</span>
        </>
      )}
    </button>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(loginAction, null);
  const [show, setShow] = useState(false);
  const [askedForHelp, setAskedForHelp] = useState(false);

  const wrap =
    "flex h-[3rem] sm:h-[3.4rem] items-center gap-3 rounded-[14px] border border-transparent bg-[var(--color-surface-sunken)] px-4 text-[var(--color-ink-muted)] transition focus-within:border-[#20c997] focus-within:bg-[var(--color-surface)] focus-within:shadow-[0_0_0_4px_rgba(32,201,151,0.1)]";
  const input =
    "min-w-0 flex-1 bg-transparent text-[0.9375rem] text-[var(--color-ink)] outline-none placeholder:text-[var(--color-ink-muted)]/60";
  const label =
    "sr-only sm:not-sr-only sm:mb-2 sm:flex sm:items-center sm:gap-2 sm:text-[0.875rem] sm:font-semibold sm:text-[var(--color-ink)]";

  return (
    <form action={action} className="mt-4 sm:mt-8">
      {next ? <input type="hidden" name="next" value={next} /> : null}

      <label className="block">
        <span className={label}>
          <Icon d={MAIL} />
          Email
        </span>
        <span className={wrap}>
          <Icon d={MAIL} />
          <input
            className={input}
            type="email"
            name="email"
            inputMode="email"
            autoComplete="email"
            placeholder="name@hicom.com.my"
            required
          />
        </span>
      </label>

      <label className="mt-3 block sm:mt-5">
        <span className={label}>
          <Icon d={LOCK} />
          Password
        </span>
        <span className={wrap}>
          <Icon d={LOCK} />
          <input
            className={input}
            type={show ? "text" : "password"}
            name="password"
            autoComplete="current-password"
            placeholder="••••••••"
            required
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="shrink-0 text-[var(--color-ink-muted)] transition hover:text-[var(--color-ink)]"
            aria-label={show ? "Hide password" : "Show password"}
          >
            <Icon d={show ? EYE_OFF : EYE} />
          </button>
        </span>
      </label>

      <div className="mt-2 flex justify-end sm:mt-4">
        <button
          type="button"
          onClick={() => setAskedForHelp(true)}
          className="text-[0.8125rem] font-semibold text-[#10a878] transition hover:underline"
        >
          Forgot password?
        </button>
      </div>

      {/*
        No reset email. There is no mail service behind this app, and a link
        that promised one would simply never arrive. A password is reset by
        whoever administers the app, so that is what this says.
      */}
      {askedForHelp ? (
        <p className="mt-3 rounded-[10px] bg-[var(--color-idle)] px-4 py-3 text-[0.8125rem] leading-[1.5] text-[var(--color-idle-ink)]">
          Passwords are reset by your HICOM Charge administrator. Ask them to set
          a new one for you, then sign in with it and change it if you wish.
        </p>
      ) : null}

      {state?.error ? (
        <p
          role="alert"
          className="mt-4 rounded-[10px] bg-[var(--color-fault)] px-4 py-3 text-[0.8125rem] text-[var(--color-fault-ink)]"
        >
          {state.error}
        </p>
      ) : null}

      <Submit />
    </form>
  );
}
