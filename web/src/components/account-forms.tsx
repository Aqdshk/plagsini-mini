"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  changePasswordAction,
  pairChargerAction,
  registerAction,
  setRateAction,
  shareAction,
  updateProfileAction,
  userLoginAction,
  type FormState,
} from "@/app/actions/account";
import { Button, Field } from "@/components/ui";

function Submit({ idle, busy, variant }: { idle: string; busy: string; variant?: "ghost" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} disabled={pending}>
      {pending ? busy : idle}
    </Button>
  );
}

export function Message({ state }: { state: FormState }) {
  if (!state?.error && !state?.ok) return null;
  return (
    <p
      role={state.error ? "alert" : "status"}
      className={`neu-inset-sm rounded-[14px] px-4 py-3 text-center text-[0.8125rem] ${
        state.error ? "text-[var(--color-fault-ink)]" : "text-[var(--color-charging-ink)]"
      }`}
    >
      {state.error ?? state.ok}
    </p>
  );
}

function authLink(path: string, next: string, pair?: string) {
  return `${path}?next=${encodeURIComponent(next)}${pair ? `&pair=${encodeURIComponent(pair)}` : ""}`;
}

const UsernameField = (props: { defaultValue?: string }) => (
  <Field
    label="Username"
    name="username"
    autoComplete="username"
    autoCapitalize="none"
    spellCheck={false}
    maxLength={30}
    placeholder="aqil88"
    required
    {...props}
  />
);

const PhoneField = (props: { defaultValue?: string }) => (
  <Field label="Phone number" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="012-345 6789" required {...props} />
);

const PlateField = (props: { defaultValue?: string }) => (
  <Field label="Car plate number" name="plate" autoCapitalize="characters" autoComplete="off" maxLength={12} placeholder="WXY 1234" required {...props} />
);

export function RegisterForm({ next, pair }: { next: string; pair?: string }) {
  const [state, action] = useActionState<FormState, FormData>(registerAction, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {pair ? <input type="hidden" name="pair" value={pair} /> : null}
      <UsernameField />
      <PhoneField />
      <PlateField />
      <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters." required />
      <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      <Submit idle="Create account" busy="Creating…" />
      <Message state={state} />
      <p className="text-center text-[0.8125rem] text-[var(--color-ink-soft)]">
        Already have an account?{" "}
        <Link href={authLink("/login", next, pair)} className="font-bold text-[var(--color-volt-deep)]">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function UserLoginForm({ next, pair, contactPhone }: { next: string; pair?: string; contactPhone: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(userLoginAction, null);
  const [help, setHelp] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {pair ? <input type="hidden" name="pair" value={pair} /> : null}
      <UsernameField />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      <div className="flex justify-end">
        <button type="button" onClick={() => setHelp(true)} className="text-[0.8125rem] font-semibold text-[var(--color-volt-deep)]">
          Forgot password?
        </button>
      </div>
      {/* No reset email: the app has no mail service. An admin resets it. */}
      {help ? (
        <p className="neu-inset-sm rounded-[14px] px-4 py-3 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">
          {contactPhone ? `Contact the admin at ${contactPhone} to reset it.` : "Contact the admin to reset it."}
        </p>
      ) : null}
      <Submit idle="Sign in" busy="Signing in…" />
      <Message state={state} />
      <p className="text-center text-[0.8125rem] text-[var(--color-ink-soft)]">
        New here?{" "}
        <Link href={authLink("/register", next, pair)} className="font-bold text-[var(--color-volt-deep)]">
          Create an account
        </Link>
      </p>
    </form>
  );
}

/** Pair an unowned charger: at once if signed in, through an account if not. */
export function PairPrompt({ chargerId, signedIn }: { chargerId: string; signedIn: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(pairChargerAction, null);
  const here = `/c/${encodeURIComponent(chargerId)}`;
  if (!signedIn) {
    return (
      <Link
        href={authLink("/register", here, chargerId)}
        className="neu-sm neu-press block w-full rounded-[20px] px-5 py-3.5 text-center text-[0.875rem] font-bold text-[var(--color-volt-deep)]"
      >
        Create an account to pair
      </Link>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="chargerId" value={chargerId} />
      <Submit idle="Pair this charger" busy="Pairing…" variant="ghost" />
      <Message state={state} />
    </form>
  );
}

export function ProfileForm({ username, phone, plate }: { username: string; phone: string; plate: string }) {
  const [state, action] = useActionState<FormState, FormData>(updateProfileAction, null);
  return (
    <form action={action} className="space-y-4">
      <UsernameField defaultValue={username} />
      <PhoneField defaultValue={phone} />
      <PlateField defaultValue={plate} />
      <Submit idle="Save" busy="Saving…" />
      <Message state={state} />
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(changePasswordAction, null);
  return (
    <form action={action} className="space-y-4">
      <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      <Submit idle="Change password" busy="Changing…" variant="ghost" />
      <Message state={state} />
    </form>
  );
}

export function RateForm({ chargerId, ratePerKwh }: { chargerId: string; ratePerKwh: number }) {
  const [state, action] = useActionState<FormState, FormData>(setRateAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="chargerId" value={chargerId} />
      <Field
        label="Price per kWh (RM)"
        name="ratePerKwh"
        inputMode="decimal"
        defaultValue={ratePerKwh.toFixed(2)}
        hint="Only used to show an estimated total. No payment is collected."
        required
      />
      <Submit idle="Save price" busy="Saving…" variant="ghost" />
      <Message state={state} />
    </form>
  );
}

export function ShareForm({ chargerId }: { chargerId: string }) {
  const [state, action] = useActionState<FormState, FormData>(shareAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="chargerId" value={chargerId} />
      <Field label="Share with a username" name="username" autoCapitalize="none" spellCheck={false} placeholder="their username" required />
      <Submit idle="Share" busy="Sharing…" variant="ghost" />
      <Message state={state} />
    </form>
  );
}

/** A submit button that asks first. */
export function ConfirmSubmit({ children, message }: { children: React.ReactNode; message: string }) {
  return (
    <button
      type="submit"
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
      className="neu-sm neu-press shrink-0 rounded-full px-3.5 py-1.5 text-[0.75rem] font-semibold text-[var(--color-fault-ink)]"
    >
      {children}
    </button>
  );
}

/** The on/off switch used for guest charging. */
export function SwitchButton({ on, label }: { on: boolean; label: string }) {
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-[var(--color-volt)]" : "neu-inset-sm"}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
    </button>
  );
}
