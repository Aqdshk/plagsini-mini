"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { registerAction, type FormState } from "@/app/actions/auth";
import { Button, Field } from "@/components/ui";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Creating account…" : "Create account"}
    </Button>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(registerAction, null);

  return (
    <form action={action} className="mt-9 space-y-5">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label="Full name" name="name" autoComplete="name" placeholder="As per staff ID" required />
      <Field
        label="Vehicle plate number"
        name="plate"
        autoCapitalize="characters"
        placeholder="WXY 1234"
        hint="Spaces and dashes are ignored."
        required
      />
      <Field
        label="Work email"
        type="email"
        name="email"
        inputMode="email"
        autoComplete="email"
        placeholder="name@hicom.com.my"
        required
      />
      <Field
        label="Mobile number"
        type="tel"
        name="phone"
        inputMode="tel"
        autoComplete="tel"
        placeholder="012 345 6789"
        required
      />
      <Field
        label="Password"
        type="password"
        name="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        minLength={8}
        required
      />

      {state?.error ? (
        <p
          role="alert"
          className="rounded-[6px] bg-[var(--color-fault)] px-4 py-3 text-[0.8125rem] text-[var(--color-fault-ink)]"
        >
          {state.error}
        </p>
      ) : null}

      <div className="pt-2">
        <Submit />
      </div>
    </form>
  );
}
