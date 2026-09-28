"use client";

import { useActionState } from "react";
import { setPaymentAction, type PaymentState } from "@/app/actions/payments";

/**
 * The owner's buttons on one session: mark paid, waive, or undo.
 * An amount box appears only when the app could not price the charge.
 */
export function PaymentControls({
  id,
  status,
  needsAmount,
}: {
  id: number;
  status: string;
  needsAmount: boolean;
}) {
  const [state, action] = useActionState<PaymentState, FormData>(setPaymentAction, null);

  const btn = "neu-press rounded-[12px] px-3.5 py-2 text-[0.75rem] font-semibold";

  return (
    <form action={action} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      {needsAmount && status === "unpaid" ? (
        <input
          name="amount"
          inputMode="decimal"
          placeholder="RM"
          aria-label="Amount in RM"
          className="w-20 rounded-[12px] neu-inset px-2.5 py-2 text-[0.75rem] text-[var(--color-ink)]"
        />
      ) : null}
      {status === "unpaid" ? (
        <>
          <button name="status" value="paid" className={`${btn} neu-accent`}>
            Mark paid
          </button>
          <button
            name="status"
            value="waived"
            className={`${btn} neu-sm text-[var(--color-ink)]`}
          >
            Waive
          </button>
        </>
      ) : (
        <button
          name="status"
          value="unpaid"
          className={`${btn} neu-sm text-[var(--color-ink-muted)]`}
        >
          Undo
        </button>
      )}
      {state?.error ? (
        <span className="w-full text-right text-[0.6875rem] text-[var(--color-fault-ink)]">{state.error}</span>
      ) : null}
    </form>
  );
}
