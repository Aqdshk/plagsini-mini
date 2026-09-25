/**
 * Server-side environment. Read once, fail loudly at boot rather than at 3am
 * when someone starts a charge and the key turns out to be missing.
 */
import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v || v === "replace-me") {
    throw new Error(
      `Missing env ${name}. Copy .env.example to .env.local and fill it in.`,
    );
  }
  return v;
}

/**
 * Whether a real partner key is present.
 *
 * Until C Zero issues one, the app runs on simulated chargers so the flow can
 * be built and demonstrated. Every screen that shows simulated numbers says so,
 * because the one genuinely dangerous outcome here is someone screenshotting a
 * demo reading and circulating it as a real one.
 */
export function isPlagsiniLive(): boolean {
  const key = process.env.PLAGSINI_PARTNER_API_KEY?.trim();
  return Boolean(key && key !== "replace-me" && key !== "dev-not-issued-yet");
}

export const env = {
  plagsiniBaseUrl: process.env.PLAGSINI_BASE_URL ?? "https://charger.czeros.tech",
  get plagsiniKey() {
    return required("PLAGSINI_PARTNER_API_KEY");
  },
  tenant: process.env.PLAGSINI_TENANT ?? "hicom",
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get authSecret() {
    return required("AUTH_SECRET");
  },
  appBaseUrl: process.env.APP_BASE_URL ?? "http://localhost:3000",
};
