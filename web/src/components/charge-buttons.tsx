"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { startChargeAction, stopChargeAction, type ChargeState } from "@/app/actions/charging";
import { Button } from "@/components/ui";

function Pending({ idle, busy, variant }: { idle: string; busy: string; variant?: "danger" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} disabled={pending}>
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

export function StartChargeButton({
  chargerId,
  disabled,
  disabledLabel,
  autoStart = false,
}: {
  chargerId: string;
  disabled?: boolean;
  disabledLabel?: string;
  /** Set when the visitor pressed start, signed in, and came back to finish. */
  autoStart?: boolean;
}) {
  const [state, action] = useActionState<ChargeState, FormData>(startChargeAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const fired = useRef(false);

  // Resume the charge they already asked for. Guarded by a ref because React
  // may run this effect twice in development, and starting a real charger
  // twice is not a harmless duplicate.
  useEffect(() => {
    if (!autoStart || fired.current || !formRef.current) return;
    fired.current = true;
    formRef.current.requestSubmit();
  }, [autoStart]);

  if (disabled) {
    return <Button disabled>{disabledLabel ?? "Unavailable"}</Button>;
  }

  return (
    <form action={action} ref={formRef}>
      <input type="hidden" name="chargerId" value={chargerId} />
      <Pending idle="Start charging" busy={autoStart ? "Starting your charge…" : "Starting…"} />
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
