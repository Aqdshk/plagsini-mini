"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  claimPaidAction,
  resumeChargeAction,
  startChargeAction,
  stopChargeAction,
  type ChargeState,
} from "@/app/actions/charging";
import { Button, Field } from "@/components/ui";
import { rm } from "@/lib/money";
import { PAYMENT_ENABLED } from "@/lib/payment";

function Pending({
  idle,
  busy,
  variant,
  disabled,
  className,
}: {
  idle: string;
  busy: string;
  variant?: "danger";
  disabled?: boolean;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} disabled={pending || disabled} className={className}>
      {pending ? busy : idle}
    </Button>
  );
}

function FormError({ state }: { state: ChargeState }) {
  if (!state?.error) return null;
  return (
    <p
      role="alert"
      className="neu-inset-sm mt-3 rounded-[14px] px-4 py-3 text-center text-[0.8125rem] text-[var(--color-fault-ink)]"
    >
      {state.error}
    </p>
  );
}

export type GuestDefaults = { name: string; phone: string; plate: string } | null;

/**
 * The guest's details and the start button, in one form.
 *
 * The fields stay usable while the cable is not yet in, so a guest can fill
 * them in and then plug in; only the button waits for the charger. A returning
 * phone gets last time's details filled in.
 */
export function StartChargeForm({
  chargerId,
  ratePerKwh,
  defaults,
  member,
  disabled,
  disabledLabel,
}: {
  chargerId: string;
  ratePerKwh: number;
  defaults: GuestDefaults;
  /** Paired to this charger: charges as their account, with nothing to fill in. */
  member?: { username: string; plate: string };
  disabled?: boolean;
  disabledLabel?: string;
}) {
  const [state, action] = useActionState<ChargeState, FormData>(startChargeAction, null);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="chargerId" value={chargerId} />
      {member ? (
        <p className="text-[0.9375rem] font-semibold text-[var(--color-ink)]">
          {member.username} · {member.plate}
        </p>
      ) : (
        <>
          <Field
            label="Your name"
            name="name"
            autoComplete="name"
            placeholder="Ali bin Abu"
            defaultValue={defaults?.name}
            required
          />
          <Field
            label="Phone number"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="012-345 6789"
            defaultValue={defaults?.phone}
            required
          />
          <Field
            label="Car plate (optional)"
            name="plate"
            autoCapitalize="characters"
            placeholder="WXY 1234"
            defaultValue={defaults?.plate}
          />
        </>
      )}

      {PAYMENT_ENABLED ? (
      <label className="neu-inset flex cursor-pointer items-start gap-3 rounded-[18px] px-4 py-3.5 text-[0.8125rem] leading-[1.5] text-[var(--color-ink-soft)]">
        <input type="checkbox" name="agree" required className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#7fb532]" />
        <span>
          I will pay <strong className="text-[var(--color-ink)]">{rm(ratePerKwh)} per kWh</strong> after charging, using the payment
          details shown when I finish.
        </span>
      </label>
      ) : null}

      <Pending
        idle={disabled ? (disabledLabel ?? "Unavailable") : "Start charging"}
        busy="Starting…"
        disabled={disabled}
        className={disabled ? "" : "ready-ring"}
      />
      <FormError state={state} />
    </form>
  );
}

export function StopChargeButton({ transactionRef }: { transactionRef: string }) {
  const [state, action] = useActionState<ChargeState, FormData>(stopChargeAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="transactionRef" value={transactionRef} />
      <Pending idle="Stop charging" busy="Stopping…" variant="danger" />
      <FormError state={state} />
    </form>
  );
}

export function ClaimPaidButton({ transactionRef }: { transactionRef: string }) {
  const [state, action] = useActionState<ChargeState, FormData>(claimPaidAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="transactionRef" value={transactionRef} />
      <Pending idle="I have paid" busy="Sending…" />
      <FormError state={state} />
    </form>
  );
}

/**
 * "This is my charge." For a guest whose browser forgot them: they give the
 * phone number they started with and are taken back to their charge, or to
 * its bill if it has already ended. Collapsed until asked for, so it does not
 * compete with the start form for someone who is just arriving.
 */
export function ResumeChargeForm({ chargerId, running }: { chargerId: string; running: boolean }) {
  const [state, action] = useActionState<ChargeState, FormData>(resumeChargeAction, null);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="neu-sm neu-press w-full rounded-[20px] px-5 py-3.5 text-[0.875rem] font-bold text-[var(--color-volt-deep)]"
      >
        {running ? "Is this your charge? Continue it →" : "Just finished here? See your bill →"}
      </button>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="chargerId" value={chargerId} />
      <Field
        label="Phone number you started with"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="012-345 6789"
        required
        autoFocus
      />
      <Pending idle={running ? "Continue my charge" : "Show my bill"} busy="Checking…" />
      <FormError state={state} />
    </form>
  );
}
