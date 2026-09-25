/**
 * PlagSini (C Zero) partner API client.
 *
 * This is the whole reason Plagsini Mini needs a server side at all. The partner
 * API authenticates with a bearer-equivalent header, X-Partner-API-Key, that
 * grants the power to start and stop real chargers. It must never be shipped to
 * a browser, so every call in this file runs in a route handler or server
 * component. The `server-only` import makes that a build error rather than a
 * code review question.
 *
 * Upstream shape (ChargingPlatform/api.py):
 *   POST /api/partner/charging/start           -> { transaction_ref }
 *   POST /api/partner/charging/stop            -> idempotent
 *   GET  /api/partner/charging/sessions/{ref}  -> live session state
 *
 * Amount is deliberately never sent. The guest pays the owner after charging,
 * for the kWh actually delivered, so sessions are open-ended and stop only when
 * the guest, the EV, or the owner ends them.
 */
import "server-only";
import { env } from "./env";

const TIMEOUT_MS = 10_000;

export class PlagSiniError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly upstream?: unknown,
  ) {
    super(message);
    this.name = "PlagSiniError";
  }
}

async function call<T>(
  path: string,
  init: { method: "GET" | "POST"; body?: unknown },
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${env.plagsiniBaseUrl}${path}`, {
      method: init.method,
      headers: {
        "X-Partner-API-Key": env.plagsiniKey,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (e) {
    // Abort and DNS/connection failures land here. Treat both as "upstream
    // unreachable" — the UI must not imply the charge did or did not start.
    throw new PlagSiniError(
      e instanceof Error && e.name === "AbortError"
        ? "PlagSini did not respond in time"
        : "Cannot reach PlagSini",
      504,
      e,
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let payload: unknown = text;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON body (nginx 429/502 HTML pages) — keep the raw text for logs.
  }

  if (!res.ok) {
    const detail =
      typeof payload === "object" && payload && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `PlagSini returned ${res.status}`;
    throw new PlagSiniError(detail, res.status, payload);
  }

  return payload as T;
}

export type StartResult = {
  success: boolean;
  message: string;
  charger_id: string;
  transaction_ref: string;
};

/**
 * Begin a charge. `customerId` is an opaque id for our session row; PlagSini
 * does not validate it and only writes it to its audit log, so this database
 * remains the source of truth for "who charged what".
 */
export function startCharging(input: {
  chargerId: string;
  connectorId?: number;
  customerId: string;
  externalRef?: string;
}) {
  return call<StartResult>("/api/partner/charging/start", {
    method: "POST",
    body: {
      charger_id: input.chargerId,
      connector_id: input.connectorId ?? 1,
      customer_id: input.customerId,
      external_ref: input.externalRef,
      // amount intentionally omitted -> open-ended session, no auto-stop quota.
    },
  });
}

export function stopCharging(input: {
  transactionRef: string;
  customerId: string;
}) {
  return call<{ success: boolean; message?: string }>(
    "/api/partner/charging/stop",
    {
      method: "POST",
      body: {
        transaction_ref: input.transactionRef,
        customer_id: input.customerId,
      },
    },
  );
}

export type SessionSnapshot = {
  success: boolean;
  transaction: Record<string, unknown>;
};

export function getSession(transactionRef: string) {
  return call<SessionSnapshot>(
    `/api/partner/charging/sessions/${encodeURIComponent(transactionRef)}`,
    { method: "GET" },
  );
}

export type PlatformCharger = {
  charger_id: string;
  name: string | null;
  location: string | null;
  connector_type: string | null;
  number_of_connectors: number | null;
  max_power_kw: number | null;
  /** Websocket link: "online" or "offline". */
  status: string;
  /** What the gun is doing: available, charging, faulted, unavailable. */
  availability: string;
  maintenance_mode: boolean;
  tariff_per_kwh: number;
};

/**
 * The chargers this partner key is allowed to drive.
 *
 * Scope comes from the key's own tenant binding on the platform side, never
 * from anything we send, so this cannot be widened by asking differently.
 */
export function listChargers() {
  return call<{ count: number; tenant: string | null; chargers: PlatformCharger[] }>(
    "/api/partner/chargers",
    { method: "GET" },
  );
}
