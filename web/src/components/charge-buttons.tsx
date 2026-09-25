"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  claimPaidAction,
  startChargeAction,
  stopChargeAction,
  type ChargeState,
} from "@/app/actions/charging";
import { Button, Field } from "@/components/ui";
import { rm } from "@/lib/money";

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
      className="mt-3 rounded-[6px] bg-[var(--color-fault)] px-4 py-3 text-center text-[0.8125rem] text-[var(--color-fault-ink)]"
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
  disabled,
  disabledLabel,
}: {
  chargerId: string;
  ratePerKwh: number;
  defaults: GuestDefaults;
  disabled?: boolean;
  disabledLabel?: string;
}) {
  const [state, action] = useActionState<ChargeState, FormData>(startChargeAction, null);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="chargerId" value={chargerId} />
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

      <label className="flex items-start gap-3 rounded-[14px] bg-[var(--color-pending)] px-4 py-3.5 text-[0.8125rem] leading-[1.5] text-[var(--color-pending-ink)]">
        <input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 shrink-0 accent-[#08a978]" />
        <span>
          I will pay <strong>{rm(ratePerKwh)} per kWh</strong> after charging, using the payment
          details shown when I finish.
        </span>
      </label>

      <Pending
        idle={disabled ? (disabledLabel ?? "Unavailable") : "Start charging"}
        busy="Starting…"
        disabled={disabled}
        // Sits on a white card, where the default disabled look (a faint white
        // wash made for the dark page) would vanish entirely.
        className="disabled:bg-[#e5e9ed]! disabled:text-[#787774]!"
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
