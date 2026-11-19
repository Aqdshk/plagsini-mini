/**
 * Payment collection is switched off for now (Aqid, 2026-11-19). While false,
 * guests see no pay pills, no DuitNow QR, no "I have paid", no promise to pay
 * at start, and totals read as estimates. Set back to true to restore the full
 * pay-after flow; every screen that mentions payment reads this one flag.
 */
export const PAYMENT_ENABLED = false;
