/**
 * Grouping charging sessions into days, weeks and months for the usage charts.
 *
 * Pure functions with no server imports, so the same grouping runs on the
 * staff history page and the admin report and the two can never disagree about
 * which week a session belongs to.
 *
 * Everything is bucketed on Malaysian wall time. The site is in Tanjong Malim
 * and a charge started at 7am MYT belongs to that day, not to the previous
 * one as it would in UTC. Malaysia has no daylight saving, so a fixed +8h shift
 * is exact.
 */

export type UsagePeriod = "day" | "week" | "month";

export type UsagePoint = {
  /** ISO timestamp. */
  startedAt: string;
  energyKwh: number;
  durationMin: number;
};

export type Bucket = {
  key: string;
  /** Short axis label: "16", "15 Sep", "Sep". */
  label: string;
  /** Longer label for the readout: "Tue 16 Sep", "Week of 15 Sep", "September 2026". */
  title: string;
  /** Start of the bucket as epoch ms (UTC instant). */
  start: number;
  end: number;
  kwh: number;
  sessions: number;
  minutes: number;
};

const MYT_MS = 8 * 3_600_000;
const DAY_MS = 86_400_000;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** How many buckets each period shows. */
export const BUCKET_COUNT: Record<UsagePeriod, number> = { day: 14, week: 12, month: 12 };

export const PERIOD_LABEL: Record<UsagePeriod, { tab: string; current: string; previous: string }> = {
  day: { tab: "Day", current: "Today", previous: "yesterday" },
  week: { tab: "Week", current: "This week", previous: "last week" },
  month: { tab: "Month", current: "This month", previous: "last month" },
};

/** Midnight MYT of the day containing `t`, as a UTC instant. */
function mytMidnight(t: number): number {
  return Math.floor((t + MYT_MS) / DAY_MS) * DAY_MS - MYT_MS;
}

/** A Date whose UTC fields read as MYT wall time. Only for reading fields. */
function wall(t: number): Date {
  return new Date(t + MYT_MS);
}

function bucketStarts(period: UsagePeriod, now: number): number[] {
  const count = BUCKET_COUNT[period];
  const today = mytMidnight(now);
  const starts: number[] = [];

  if (period === "day") {
    for (let i = count - 1; i >= 0; i--) starts.push(today - i * DAY_MS);
  } else if (period === "week") {
    // Weeks start on Monday, as a working week does.
    const dow = wall(today).getUTCDay();
    const monday = today - ((dow + 6) % 7) * DAY_MS;
    for (let i = count - 1; i >= 0; i--) starts.push(monday - i * 7 * DAY_MS);
  } else {
    const w = wall(today);
    for (let i = count - 1; i >= 0; i--) {
      starts.push(Date.UTC(w.getUTCFullYear(), w.getUTCMonth() - i, 1) - MYT_MS);
    }
  }
  return starts;
}

function nextStart(period: UsagePeriod, start: number): number {
  if (period === "day") return start + DAY_MS;
  if (period === "week") return start + 7 * DAY_MS;
  const w = wall(start);
  return Date.UTC(w.getUTCFullYear(), w.getUTCMonth() + 1, 1) - MYT_MS;
}

function describe(period: UsagePeriod, start: number): { label: string; title: string } {
  const w = wall(start);
  const d = w.getUTCDate();
  const m = w.getUTCMonth();
  if (period === "day") {
    return { label: String(d), title: `${DAYS[w.getUTCDay()]} ${d} ${MONTHS[m]}` };
  }
  if (period === "week") {
    return { label: `${d} ${MONTHS[m]}`, title: `Week of ${d} ${MONTHS[m]}` };
  }
  return { label: MONTHS[m], title: `${MONTHS_LONG[m]} ${w.getUTCFullYear()}` };
}

/**
 * The last N days, weeks or months up to and including the current one, with
 * every bucket present even when nothing happened in it. A chart that skips
 * empty weeks draws a busy month and a dead month side by side as if they
 * were neighbours.
 */
export function bucketize(points: UsagePoint[], period: UsagePeriod, nowIso: string): Bucket[] {
  const now = new Date(nowIso).getTime();
  const buckets: Bucket[] = bucketStarts(period, now).map((start) => ({
    key: String(start),
    ...describe(period, start),
    start,
    end: nextStart(period, start),
    kwh: 0,
    sessions: 0,
    minutes: 0,
  }));

  const first = buckets[0].start;
  const last = buckets[buckets.length - 1].end;

  for (const p of points) {
    const t = new Date(p.startedAt).getTime();
    if (t < first || t >= last) continue;
    // Buckets are few (at most fourteen), so a scan is simpler than index maths
    // that would have to special-case month lengths.
    const b = buckets.find((x) => t >= x.start && t < x.end);
    if (!b) continue;
    b.kwh += p.energyKwh;
    b.sessions += 1;
    b.minutes += p.durationMin;
  }
  return buckets;
}

/** Sessions started in each hour of the day (MYT), for spotting the busy hours. */
export function byHour(points: UsagePoint[], from: number, to: number): number[] {
  const hours = new Array<number>(24).fill(0);
  for (const p of points) {
    const t = new Date(p.startedAt).getTime();
    if (t < from || t >= to) continue;
    hours[wall(t).getUTCHours()] += 1;
  }
  return hours;
}

/** Percent change from `prev` to `cur`, or null when there is nothing to compare with. */
export function change(cur: number, prev: number): number | null {
  if (prev <= 0) return null;
  return ((cur - prev) / prev) * 100;
}

/** Energy readable at any size: "0.35 kWh" is not "0.3". */
export function fmtKwh(kwh: number): string {
  if (kwh === 0) return "0";
  if (kwh < 10) return kwh.toFixed(2);
  if (kwh < 100) return kwh.toFixed(1);
  return Math.round(kwh).toLocaleString("en-MY");
}

export function fmtHours(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}
