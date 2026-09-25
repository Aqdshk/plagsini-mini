"use client";

/* eslint-disable @next/next/no-img-element -- previews a local file and a data URL */
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { saveSettingsAction, type SettingsState } from "@/app/actions/settings";
import { Field } from "@/components/ui";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full items-center justify-center rounded-[14px] bg-[linear-gradient(135deg,#08b981,#18cfa0)] px-5 py-3 text-[0.875rem] font-bold text-white transition active:scale-[0.98] disabled:opacity-40"
    >
      {pending ? "Saving…" : "Save"}
    </button>
  );
}

export function SettingsForm({
  initial,
}: {
  initial: {
    siteName: string;
    payeeName: string | null;
    paymentNote: string | null;
    contactPhone: string | null;
    duitnowQr: string | null;
  };
}) {
  const [state, action] = useActionState<SettingsState, FormData>(saveSettingsAction, null);
  const [preview, setPreview] = useState<string | null>(initial.duitnowQr);

  return (
    <form action={action} className="space-y-5">
      <Field
        label="Property name"
        name="siteName"
        defaultValue={initial.siteName}
        hint="Shown at the top of every guest screen and on the QR stickers."
        required
      />

      <div>
        <span className="text-[0.8125rem] font-medium text-[var(--color-ink)]">DuitNow QR</span>
        <div className="mt-2 flex items-start gap-4">
          <div className="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[var(--color-line)] bg-[var(--color-surface-sunken)]">
            {preview ? (
              <img src={preview} alt="DuitNow QR preview" className="h-full w-full object-contain" />
            ) : (
              <span className="px-2 text-center text-[0.6875rem] text-[var(--color-ink-muted)]">No QR yet</span>
            )}
          </div>
          <div className="min-w-0 space-y-2">
            <input
              type="file"
              name="duitnowQr"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setPreview(URL.createObjectURL(f));
              }}
              className="block w-full text-[0.75rem] text-[var(--color-ink-muted)] file:mr-3 file:rounded-[8px] file:border-0 file:bg-[var(--color-surface-sunken)] file:px-3 file:py-2 file:text-[0.75rem] file:font-semibold file:text-[var(--color-ink)]"
            />
            <p className="text-[0.75rem] leading-[1.5] text-[var(--color-ink-muted)]">
              A screenshot of your bank or e-wallet&apos;s DuitNow QR. PNG or JPG, under 1 MB.
              Guests scan it on the receipt.
            </p>
            {initial.duitnowQr ? (
              <label className="flex items-center gap-2 text-[0.75rem] text-[var(--color-ink-muted)]">
                <input type="checkbox" name="removeQr" /> Remove current QR
              </label>
            ) : null}
          </div>
        </div>
      </div>

      <Field
        label="Pay to (name on the account)"
        name="payeeName"
        defaultValue={initial.payeeName ?? ""}
        placeholder="Ahmad bin Ali"
        hint="So the guest can check the name their bank shows before they pay."
      />
      <Field
        label="Contact phone"
        name="contactPhone"
        type="tel"
        defaultValue={initial.contactPhone ?? ""}
        placeholder="012-345 6789"
      />
      <label className="block">
        <span className="text-[0.8125rem] font-medium text-[var(--color-ink)]">Note on the receipt</span>
        <textarea
          name="paymentNote"
          rows={3}
          defaultValue={initial.paymentNote ?? ""}
          placeholder="Or bank transfer to Maybank 1234 5678 9012"
          className="mt-2 w-full rounded-[14px] border border-transparent bg-[var(--color-surface-sunken)] px-4 py-3 text-[0.9375rem] text-[var(--color-ink)] outline-none focus:border-[#20c997] focus:bg-[var(--color-surface)]"
        />
      </label>

      <Submit />
      {state?.error || state?.ok ? (
        <p
          role="alert"
          className={`rounded-[6px] px-4 py-2.5 text-[0.8125rem] ${
            state.error
              ? "bg-[var(--color-fault)] text-[var(--color-fault-ink)]"
              : "bg-[var(--color-charging)] text-[var(--color-charging-ink)]"
          }`}
        >
          {state.error ?? state.ok}
        </p>
      ) : null}
    </form>
  );
}
