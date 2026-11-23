"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  adminCreateUserAction,
  adminDeleteChargerAction,
  adminPairAction,
  adminSetOwnerAction,
  adminSetPasswordAction,
  adminUpdateUserAction,
  type AdminFormState,
} from "@/app/actions/users-admin";
import { ConfirmSubmit, Message } from "@/components/account-forms";
import { Button, Field } from "@/components/ui";

function Submit({ idle, busy, ghost }: { idle: string; busy: string; ghost?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={ghost ? "ghost" : undefined} disabled={pending}>
      {pending ? busy : idle}
    </Button>
  );
}

export function CreateUserForm() {
  const [state, action] = useActionState<AdminFormState, FormData>(adminCreateUserAction, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Username" name="username" autoCapitalize="none" spellCheck={false} maxLength={30} required />
      <Field label="Phone number" name="phone" type="tel" required />
      <Field label="Car plate" name="plate" autoCapitalize="characters" maxLength={12} required />
      <Field label="Password" name="password" type="text" autoComplete="off" minLength={8} hint="Give it to the user; they can change it under Account." required />
      <div className="space-y-3 sm:col-span-2">
        <Submit idle="Create user" busy="Creating…" />
        <Message state={state} />
      </div>
    </form>
  );
}

export function EditUserForm({ id, username, phone, plate }: { id: number; username: string; phone: string; plate: string }) {
  const [state, action] = useActionState<AdminFormState, FormData>(adminUpdateUserAction, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="userId" value={id} />
      <Field label="Username" name="username" defaultValue={username} autoCapitalize="none" spellCheck={false} maxLength={30} required />
      <Field label="Phone number" name="phone" type="tel" defaultValue={phone} required />
      <Field label="Car plate" name="plate" defaultValue={plate} autoCapitalize="characters" maxLength={12} required />
      <Submit idle="Save" busy="Saving…" />
      <Message state={state} />
    </form>
  );
}

export function SetPasswordForm({ id }: { id: number }) {
  const [state, action] = useActionState<AdminFormState, FormData>(adminSetPasswordAction, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="userId" value={id} />
      <Field label="New password" name="password" type="text" autoComplete="off" minLength={8} required />
      <Submit idle="Set password" busy="Setting…" ghost />
      <Message state={state} />
    </form>
  );
}

export function PairChargerForm({ id, chargers }: { id: number; chargers: { id: string; name: string; owner: string | null }[] }) {
  const [state, action] = useActionState<AdminFormState, FormData>(adminPairAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="userId" value={id} />
      <label className="block">
        <span className="text-[0.8125rem] font-semibold text-[var(--color-ink)]">Pair a charger</span>
        <select
          name="chargerId"
          required
          defaultValue=""
          className="neu-inset mt-2 w-full rounded-[16px] px-4 py-3.5 text-[0.9375rem] text-[var(--color-ink)] outline-none"
        >
          <option value="" disabled>
            Choose a charger
          </option>
          {chargers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.id}){c.owner ? ` · owner ${c.owner}` : " · no owner"}
            </option>
          ))}
        </select>
      </label>
      <Submit idle="Pair" busy="Pairing…" ghost />
      <Message state={state} />
    </form>
  );
}

export function SetOwnerForm({ chargerId, hasOwner }: { chargerId: string; hasOwner: boolean }) {
  const [state, action] = useActionState<AdminFormState, FormData>(adminSetOwnerAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="chargerId" value={chargerId} />
      <Field
        label={hasOwner ? "Change owner" : "Set owner"}
        name="username"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="username"
        hint={hasOwner ? "The current owner stays on as a shared user." : "The account must already exist."}
        required
      />
      <Submit idle={hasOwner ? "Change owner" : "Set owner"} busy="Saving…" ghost />
      <Message state={state} />
    </form>
  );
}

export function DeleteChargerForm({ chargerId, name }: { chargerId: string; name: string }) {
  const [state, action] = useActionState<AdminFormState, FormData>(adminDeleteChargerAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="chargerId" value={chargerId} />
      <ConfirmSubmit message={`Delete ${name}? This cannot be undone.`}>Delete charger</ConfirmSubmit>
      <Message state={state} />
    </form>
  );
}
