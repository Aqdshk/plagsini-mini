"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { addBayAction, toggleBayAction, updateBayAction, type BayState } from "@/app/actions/bays";
import { Field } from "@/components/ui";

function Submit({ idle, busy }: { idle: string; busy: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full items-center justify-center rounded-full neu-accent px-5 py-3 text-[0.875rem] font-bold transition active:scale-[0.98] disabled:opacity-40"
    >
      {pending ? busy : idle}
    </button>
  );
}

function Notice({ state }: { state: BayState }) {
  if (!state?.error && !state?.ok) return null;
  const bad = Boolean(state.error);
  return (
    <p
      role="alert"
      className={`mt-3 rounded-[6px] px-4 py-2.5 text-[0.8125rem] ${
        bad
          ? "neu-inset-sm text-[var(--color-fault-ink)]"
          : "neu-inset-sm text-[var(--color-charging-ink)]"
      }`}
    >
      {state.error ?? state.ok}
    </p>
  );
}

export type AddableCharger = {
  chargePointId: string;
  name: string | null;
  location: string | null;
  connectorType: string | null;
  maxPowerKw: number | null;
};

/**
 * Adding a bay.
 *
 * The charge point id is chosen from the platform's own list wherever that list
 * can be fetched, because it is an identifier that exists inside PlagSini and
 * nowhere an owner can see it. Typing it from memory is how a bay
 * ends up looking correct, printing a QR code that scans, and failing only when
 * somebody is standing at the charger holding a cable.
 *
 * `available` is null when there is no partner key yet or the platform did not
 * answer, which is not the same as an empty list. Empty means every charger is
 * already registered; null falls back to typing the id by hand.
 */
export function AddBayForm({ available }: { available: AddableCharger[] | null }) {
  const [state, action] = useActionState<BayState, FormData>(addBayAction, null);
  const [picked, setPicked] = useState("");

  const chosen = available?.find((c) => c.chargePointId === picked) ?? null;

  if (available !== null && available.length === 0) {
    return (
      <p className="text-[0.875rem] text-[var(--color-ink-muted)]">
        Every charger on this account is already registered. New ones appear
        here once C Zero adds them to your account.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-4">
      {available ? (
        <label className="block">
          <span className="mb-1.5 block text-[0.8125rem] font-medium text-[var(--color-ink)]">
            Charger
          </span>
          <select
            name="chargePointId"
            required
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
            className="w-full rounded-[14px] neu-inset px-4 py-3.5 text-[0.9375rem] text-[var(--color-ink)] outline-none transition"
          >
            <option value="">Choose a charger…</option>
            {available.map((c) => (
              <option key={c.chargePointId} value={c.chargePointId}>
                {c.name ? `${c.name} — ${c.chargePointId}` : c.chargePointId}
              </option>
            ))}
          </select>
          <span className="mt-1.5 block text-[0.75rem] text-[var(--color-ink-muted)]">
            Only chargers on your PlagSini account are listed.
          </span>
        </label>
      ) : (
        <Field
          label="Charge point ID"
          name="chargePointId"
          placeholder="HCM-A01"
          autoCapitalize="characters"
          hint="Must match exactly what the charger reports to the platform. Ask C Zero if you are not sure: a wrong ID fails only at the charger."
        />
      )}
      {/* Keyed on the pick so choosing a charger refills these rather than
          leaving whatever was typed against the previous one. */}
      <Field
        label="Charger name"
        name="name"
        placeholder="Porch charger"
        defaultValue={chosen?.name ?? undefined}
        key={`name-${picked}`}
      />
      <Field
        label="Location"
        name="location"
        placeholder="Front porch"
        defaultValue={chosen?.location ?? undefined}
        key={`loc-${picked}`}
      />
      <div className="grid grid-cols-2 gap-4">
        <Field
          label="Connector"
          name="connectorType"
          placeholder="Type 2"
          defaultValue={chosen?.connectorType ?? undefined}
          key={`conn-${picked}`}
        />
        <Field
          label="Max power (kW)"
          name="maxPowerKw"
          inputMode="decimal"
          placeholder="7.4"
          defaultValue={chosen?.maxPowerKw != null ? String(chosen.maxPowerKw) : undefined}
          key={`kw-${picked}`}
        />
      </div>
      <Field
        label="Rate (RM per kWh)"
        name="ratePerKwh"
        inputMode="decimal"
        placeholder="0.90"
        required
        hint="What guests pay on this charger. You can change it later; it applies to new charges only."
      />
      <Submit idle="Add charger" busy="Adding…" />
      <Notice state={state} />
    </form>
  );
}

export function ToggleBayButton({
  id,
  active,
}: {
  id: number;
  active: boolean;
}) {
  const [state, action] = useActionState<BayState, FormData>(toggleBayAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        className="text-[0.75rem] font-medium text-[var(--color-ink-muted)] underline underline-offset-4 hover:text-[var(--color-ink)]"
      >
        {active ? "Retire" : "Restore"}
      </button>
      {state?.error ? (
        <span className="ml-2 text-[0.6875rem] text-[var(--color-fault-ink)]">{state.error}</span>
      ) : null}
    </form>
  );
}

/** Name, location and price of a registered charger, edited in place. */
export function EditBayForm({
  id,
  name,
  location,
  connectorType,
  maxPowerKw,
  ratePerKwh,
}: {
  id: number;
  name: string;
  location: string | null;
  connectorType: string | null;
  maxPowerKw: number | null;
  ratePerKwh: number;
}) {
  const [state, action] = useActionState<BayState, FormData>(updateBayAction, null);
  return (
    <form action={action} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <Field label="Name" name="name" defaultValue={name} required />
      <Field label="Location" name="location" defaultValue={location ?? ""} />
      <Field label="Connector" name="connectorType" defaultValue={connectorType ?? ""} />
      <Field label="Max power (kW)" name="maxPowerKw" inputMode="decimal" defaultValue={maxPowerKw ?? ""} />
      <Field label="RM / kWh" name="ratePerKwh" inputMode="decimal" defaultValue={ratePerKwh.toFixed(2)} required />
      <div className="sm:col-span-2">
        <Submit idle="Save" busy="Saving…" />
      </div>
      <div className="sm:col-span-2">
        <Notice state={state} />
      </div>
    </form>
  );
}
