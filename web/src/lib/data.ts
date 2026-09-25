/**
 * Shared shapes.
 *
 * This module used to carry fixture data as well. Bays now come from the
 * database and sessions from the charge_sessions table, so only the types
 * survive. Keeping them here means a screen imports one thing whether the value
 * behind it came from our database or from the charging platform.
 */

/**
 * What a bay is doing, in the terms OCPP actually reports.
 *
 * This used to be four values, and anything the charger reported outside them
 * fell through to "offline". A charger sitting in Preparing, which is what it
 * says the moment someone plugs the cable in, would therefore have been shown
 * as offline with the start button disabled: the one moment the person is
 * standing there ready to charge.
 *
 * SuspendedEV and SuspendedEVSE are collapsed into one state. The distinction
 * is whether the car or the charger called the pause, which matters to an
 * engineer reading logs and not at all to someone waiting by their car.
 */
export type ChargerStatus =
  | "available"
  | "preparing"
  | "charging"
  | "suspended"
  | "finishing"
  | "reserved"
  | "offline"
  | "fault";

export type LiveSession = {
  transactionRef: string;
  chargerId: string;
  chargerName: string;
  startedAt: string;
  /** Percent 0-100. Null when the charger or EV does not report SoC over OCPP. */
  soc: number | null;
  powerKw: number;
  currentA: number;
  voltageV: number;
  energyKwh: number;
  /**
   * When the charger last reported. Null when it has reported nothing yet.
   *
   * Shown as an age on the live screen, because the screen cannot otherwise
   * tell "the charger sends a reading once a minute" apart from "this app has
   * stopped working", and they look identical while the numbers sit still.
   */
  readingAt: string | null;
};

export type AdminSession = {
  transactionRef: string;
  staffId: number;
  staffName: string;
  plate: string;
  chargerId: string;
  chargerName: string;
  startedAt: string;
  durationMin: number;
  energyKwh: number;
  /** Highest power observed during the session. */
  peakKw: number;
};
