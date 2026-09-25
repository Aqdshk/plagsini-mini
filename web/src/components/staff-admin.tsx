"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  createStaffAction,
  resetPasswordAction,
  toggleStaffAction,
  updateStaffAction,
  type StaffState,
} from "@/app/actions/staff";
import { Field } from "@/components/ui";

type Row = {
  id: number;
  name: string;
  email: string;
  plate: string;
  phone: string;
  role: string;
  active: boolean;
};

function Submit({ idle, busy, tone = "dark" }: { idle: string; busy: string; tone?: "dark" | "quiet" }) {
  const { pending } = useFormStatus();
  const cls =
    tone === "dark"
      ? "bg-[linear-gradient(135deg,#08b981,#18cfa0)] font-semibold text-white"
      : "border border-[var(--color-line)] bg-[var(--color-surface-sunken)] text-[var(--color-ink)]";
  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex items-center justify-center rounded-[12px] px-4 py-2.5 text-[0.8125rem] font-medium transition active:scale-[0.98] disabled:opacity-40 ${cls}`}
    >
      {pending ? busy : idle}
    </button>
  );
}

function Notice({ state }: { state: StaffState }) {
  if (!state?.error && !state?.ok) return null;
  const bad = Boolean(state.error);
  return (
    <p
      role="alert"
      className={`mt-3 rounded-[6px] px-4 py-2.5 text-[0.8125rem] ${
        bad
          ? "bg-[var(--color-fault)] text-[var(--color-fault-ink)]"
          : "bg-[var(--color-charging)] text-[var(--color-charging-ink)]"
      }`}
    >
      {state.error ?? state.ok}
    </p>
  );
}

function RoleSelect({ value }: { value: string }) {
  return (
    <label className="block">
      <span className="text-[0.8125rem] font-medium text-[var(--color-ink)]">Role</span>
      <select
        name="role"
        defaultValue={value}
        className="mt-2 w-full rounded-[14px] border border-transparent bg-[var(--color-surface-sunken)] px-4 py-3.5 text-[0.9375rem] text-[var(--color-ink)] outline-none transition focus:border-[#20c997] focus:bg-[var(--color-surface)] focus:shadow-[0_0_0_4px_rgba(32,201,151,0.1)]"
      >
        <option value="staff">Staff, charges only</option>
        <option value="admin">Administrator, sees everything</option>
      </select>
    </label>
  );
}

function EditPanel({ row }: { row: Row }) {
  const [edit, editAction] = useActionState<StaffState, FormData>(updateStaffAction, null);
  const [toggle, toggleAction] = useActionState<StaffState, FormData>(toggleStaffAction, null);
  const [reset, resetAction] = useActionState<StaffState, FormData>(resetPasswordAction, null);

  return (
    <div className="border-t border-[var(--color-line)] bg-[var(--color-surface-sunken)] px-5 py-5">
      <form action={editAction} className="space-y-4">
        <input type="hidden" name="id" value={row.id} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" name="name" defaultValue={row.name} />
          <Field label="Vehicle plate" name="plate" defaultValue={row.plate} autoCapitalize="characters" />
          <Field label="Email" name="email" type="email" defaultValue={row.email} />
          <Field label="Mobile" name="phone" type="tel" defaultValue={row.phone} />
        </div>
        <RoleSelect value={row.role} />
        <Submit idle="Save changes" busy="Saving…" />
        <Notice state={edit} />
      </form>

      <div className="mt-6 grid gap-4 border-t border-[var(--color-line)] pt-5 sm:grid-cols-2">
        <form action={resetAction}>
          <input type="hidden" name="id" value={row.id} />
          <Field
            label="Set a new password"
            name="password"
            type="text"
            placeholder="At least 8 characters"
            hint="Signs them out everywhere. Hand it over in person."
          />
          <div className="mt-3">
            <Submit idle="Reset password" busy="Resetting…" tone="quiet" />
          </div>
          <Notice state={reset} />
        </form>

        <form action={toggleAction}>
          <span className="text-[0.8125rem] font-medium text-[var(--color-ink)]">
            {row.active ? "Deactivate account" : "Reactivate account"}
          </span>
          <p className="mt-2 text-[0.75rem] leading-[1.5] text-[var(--color-ink-muted)]">
            {row.active
              ? "Blocks sign in and ends their sessions. Charging history is kept."
              : "Restores sign in. They will need their password."}
          </p>
          <input type="hidden" name="id" value={row.id} />
          <div className="mt-3">
            <Submit idle={row.active ? "Deactivate" : "Reactivate"} busy="Working…" tone="quiet" />
          </div>
          <Notice state={toggle} />
        </form>
      </div>
    </div>
  );
}

export function StaffList({ rows, meId }: { rows: Row[]; meId: number }) {
  const [openId, setOpenId] = useState<number | null>(null);

  return (
    <div className="surface mt-4 overflow-hidden rounded-[20px] bg-[var(--color-surface)] shadow-[0_18px_44px_rgba(0,0,0,0.28)]">
      {rows.map((r) => (
        <div key={r.id} className="border-b border-[var(--color-line)] last:border-0">
          <button
            onClick={() => setOpenId(openId === r.id ? null : r.id)}
            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
          >
            <div className={`min-w-0 ${r.active ? "" : "[&_*]:text-[var(--color-ink-muted)]"}`}>
              <div className="text-[0.9375rem] font-medium text-[var(--color-ink)]">
                {r.name}
                {r.id === meId ? (
                  <span className="ml-2 text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">
                    you
                  </span>
                ) : null}
                {r.role === "admin" ? (
                  <span className="ml-2 rounded-full bg-[var(--color-idle)] px-2 py-0.5 text-[0.625rem] font-medium uppercase tracking-[0.08em] text-[var(--color-idle-ink)]">
                    admin
                  </span>
                ) : null}
                {r.active ? null : (
                  <span className="ml-2 text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--color-fault-ink)]">
                    inactive
                  </span>
                )}
              </div>
              <div className="mt-0.5 truncate text-[0.75rem] text-[var(--color-ink-muted)]">
                {r.email}
              </div>
              <div className="mt-1 font-[family-name:var(--font-geist-mono)] text-[0.6875rem] text-[var(--color-ink-muted)]">
                {r.plate} · {r.phone}
              </div>
            </div>
            <span className="shrink-0 text-[1.125rem] leading-none text-[var(--color-ink-muted)]">
              {openId === r.id ? "−" : "+"}
            </span>
          </button>
          {openId === r.id ? <EditPanel row={r} /> : null}
        </div>
      ))}
    </div>
  );
}

export function AddStaffForm() {
  const [state, action] = useActionState<StaffState, FormData>(createStaffAction, null);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" placeholder="As per staff ID" />
        <Field label="Vehicle plate" name="plate" placeholder="WXY 1234" autoCapitalize="characters" />
        <Field label="Email" name="email" type="email" placeholder="name@hicom.com.my" />
        <Field label="Mobile" name="phone" type="tel" placeholder="012 345 6789" />
      </div>
      <Field
        label="Temporary password"
        name="password"
        type="text"
        placeholder="At least 8 characters"
        hint="They can change it later. Hand it over in person."
      />
      <RoleSelect value="staff" />
      <Submit idle="Add staff member" busy="Adding…" />
      <Notice state={state} />
    </form>
  );
}
