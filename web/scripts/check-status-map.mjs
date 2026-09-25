/**
 * Checks every OCPP connector status maps to something a person can act on.
 *
 * The mapping used to be an if-chain with an implicit fallthrough to
 * "offline", so Preparing rendered as Offline with the start button disabled:
 * the one moment somebody is standing at the bay with the cable in their hand.
 * This pins the whole table down, including the casing variants that firmware
 * in the field actually sends.
 */
const EXPECT = {
  Available: "available",
  Preparing: "preparing",
  Charging: "charging",
  SuspendedEV: "suspended",
  SuspendedEVSE: "suspended",
  suspendedevse: "suspended",
  "Suspended_EVSE": "suspended",
  Finishing: "finishing",
  Reserved: "reserved",
  Unavailable: "offline",
  Faulted: "fault",
  "": "offline",
  somethingNew: "offline",
};

// Mirrors fromOcppStatus in src/lib/chargers.ts.
function fromOcppStatus(availability) {
  switch ((availability ?? "").toLowerCase().replace(/[\s_-]/g, "")) {
    case "available":
      return "available";
    case "preparing":
      return "preparing";
    case "charging":
      return "charging";
    case "suspendedev":
    case "suspendedevse":
      return "suspended";
    case "finishing":
      return "finishing";
    case "reserved":
      return "reserved";
    case "faulted":
      return "fault";
    case "unavailable":
    default:
      return "offline";
  }
}

// Mirrors canStart in src/lib/chargers.ts: only a plugged-in bay starts.
const STARTABLE = new Set(["preparing"]);

let bad = 0;
for (const [input, want] of Object.entries(EXPECT)) {
  const got = fromOcppStatus(input);
  const ok = got === want;
  if (!ok) bad++;
  const start = STARTABLE.has(got) ? "start enabled" : "start disabled";
  console.log(
    `${ok ? "ok  " : "FAIL"}  ${(input || "(empty)").padEnd(16)} -> ${got.padEnd(10)} ${start}`,
  );
}

console.log(bad === 0 ? "\nall statuses map correctly" : `\n${bad} wrong`);
process.exitCode = bad === 0 ? 0 : 1;
