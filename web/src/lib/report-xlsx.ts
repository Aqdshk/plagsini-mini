import "server-only";
import ExcelJS from "exceljs";
import {
  BUCKET_COUNT,
  bucketize,
  type UsagePeriod,
} from "@/lib/analytics";
import { SITE_NAME, SITE_PLACE } from "@/lib/site";

/**
 * The admin report as an Excel workbook.
 *
 * Built for the person it is emailed on to, who will open it in Excel and
 * nothing else: real numbers and real dates rather than text that looks like
 * them, so they sort, filter and sum; a header that says what they are looking
 * at; and the same ranges and utilisation arithmetic as the screen, so the two
 * never disagree in a meeting.
 */

export type ExportSession = {
  transactionRef: string;
  staffId: number;
  staffName: string;
  plate: string;
  chargerId: string;
  chargerName: string;
  startedAt: Date;
  endedAt: Date | null;
  status: string;
  durationMin: number;
  energyKwh: number;
  peakKw: number;
};

export type ExportBay = { chargePointId: string; name: string };

const NAVY = "FF0F2B3C";
const GREEN = "FF08A978";
const MINT = "FF18CFA0";
const ZEBRA = "FFF3F7FB";
const LINE = "FFDCE3EA";
const MUTED = "FF6B7A86";

const MYT_MS = 8 * 3_600_000;

const RANGE_LABEL: Record<UsagePeriod, string> = {
  day: `Last ${BUCKET_COUNT.day} days, by day`,
  week: `Last ${BUCKET_COUNT.week} weeks, by week`,
  month: `Last ${BUCKET_COUNT.month} months, by month`,
};

const STATUS_LABEL: Record<string, string> = {
  completed: "Completed",
  expired: "Not stopped",
  failed: "Failed",
};

/**
 * Excel has no time zones: a date cell is wall time. Shifting by +8h before
 * writing makes the cell read as the Malaysian time the charge happened.
 */
function myt(d: Date): Date {
  return new Date(d.getTime() + MYT_MS);
}

function stamp(d: Date): string {
  return myt(d).toISOString().replace("T", " ").slice(0, 16);
}

/** Title band and subtitle shared by every sheet. */
function header(ws: ExcelJS.Worksheet, title: string, sub: string, width: number) {
  ws.mergeCells(1, 1, 1, width);
  const t = ws.getCell(1, 1);
  t.value = title;
  t.font = { name: "Calibri", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
  t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  t.alignment = { vertical: "middle", indent: 1 };
  ws.getRow(1).height = 38;

  ws.mergeCells(2, 1, 2, width);
  const s = ws.getCell(2, 1);
  s.value = sub;
  s.font = { name: "Calibri", size: 10, color: { argb: "FFFFFFFF" } };
  s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREEN } };
  s.alignment = { vertical: "middle", indent: 1 };
  ws.getRow(2).height = 22;

  ws.getRow(3).height = 10;
}

type Col = {
  header: string;
  key: string;
  width: number;
  numFmt?: string;
  align?: "left" | "right" | "center";
  /** Summed in the totals row, labelled "Total", or a fixed figure. */
  total?: "sum" | "label" | { value: number | null };
};

/**
 * A styled table starting at `top`: navy header, zebra rows, hairline borders,
 * optional totals row. Returns the row after the table.
 */
function table(
  ws: ExcelJS.Worksheet,
  top: number,
  cols: Col[],
  rows: Record<string, unknown>[],
  opts: { totals?: boolean; filter?: boolean } = {},
): { first: number; last: number; next: number } {
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.max(col.width ?? 0, c.width);
  });

  const head = ws.getRow(top);
  cols.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.alignment = {
      vertical: "middle",
      horizontal: c.align ?? (c.numFmt ? "right" : "left"),
      wrapText: true,
    };
    cell.border = { bottom: { style: "thin", color: { argb: GREEN } } };
  });
  head.height = 24;

  rows.forEach((r, ri) => {
    const row = ws.getRow(top + 1 + ri);
    cols.forEach((c, ci) => {
      const cell = row.getCell(ci + 1);
      cell.value = (r[c.key] ?? null) as ExcelJS.CellValue;
      if (c.numFmt) cell.numFmt = c.numFmt;
      cell.font = { size: 10, color: { argb: "FF1B2730" } };
      cell.alignment = { vertical: "middle", horizontal: c.align ?? (c.numFmt ? "right" : "left") };
      cell.border = { bottom: { style: "hair", color: { argb: LINE } } };
      if (ri % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA } };
    });
    row.height = 18;
  });

  const first = top + 1;
  const last = top + rows.length;
  let next = last + 1;

  if (opts.totals && rows.length > 0) {
    const row = ws.getRow(next);
    cols.forEach((c, ci) => {
      const cell = row.getCell(ci + 1);
      const letter = ws.getColumn(ci + 1).letter;
      if (c.total === "sum") {
        cell.value = { formula: `SUBTOTAL(9,${letter}${first}:${letter}${last})` };
        if (c.numFmt) cell.numFmt = c.numFmt;
      } else if (c.total === "label") {
        cell.value = "Total";
      } else if (c.total) {
        // Averages and shares do not add up, so the overall figure is
        // computed from the totals and passed in.
        cell.value = c.total.value;
        if (c.numFmt) cell.numFmt = c.numFmt;
      }
      cell.font = { bold: true, size: 10, color: { argb: NAVY } };
      cell.alignment = { horizontal: c.align ?? (c.numFmt ? "right" : "left") };
      cell.border = { top: { style: "medium", color: { argb: NAVY } } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE6F7F1" } };
    });
    row.height = 20;
    next += 1;
  }

  if (opts.filter && rows.length > 0) {
    ws.autoFilter = {
      from: { row: top, column: 1 },
      to: { row: last, column: cols.length },
    };
  }

  return { first, last, next };
}

/** A green in-cell bar, so the biggest numbers stand out without a chart. */
function dataBar(ws: ExcelJS.Worksheet, col: number, first: number, last: number) {
  if (last < first) return;
  const letter = ws.getColumn(col).letter;
  ws.addConditionalFormatting({
    ref: `${letter}${first}:${letter}${last}`,
    rules: [
      {
        type: "dataBar",
        priority: 1,
        gradient: true,
        cfvo: [{ type: "num", value: 0 }, { type: "max" }],
        color: { argb: MINT },
      } as ExcelJS.DataBarRuleType,
    ],
  });
}

export async function buildReport(input: {
  period: UsagePeriod;
  sessions: ExportSession[];
  bays: ExportBay[];
  now: Date;
}): Promise<Buffer> {
  const { period, sessions, bays, now } = input;
  const nowIso = now.toISOString();
  const nowMs = now.getTime();

  const buckets = bucketize(
    sessions.map((s) => ({
      startedAt: s.startedAt.toISOString(),
      energyKwh: s.energyKwh,
      durationMin: s.durationMin,
    })),
    period,
    nowIso,
  );
  const from = buckets[0].start;
  const to = buckets[buckets.length - 1].end;
  const inRange = sessions
    .filter((s) => s.startedAt.getTime() >= from && s.startedAt.getTime() < to)
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

  const bayCount = bays.length;
  const spanMin = (b: { start: number; end: number }) => Math.max((Math.min(b.end, nowMs) - b.start) / 60_000, 0);
  const util = (minutes: number, span: number, n = bayCount) => (n > 0 && span > 0 ? Math.min(minutes / (n * span), 1) : null);

  const totalKwh = inRange.reduce((n, s) => n + s.energyKwh, 0);
  const totalMin = inRange.reduce((n, s) => n + s.durationMin, 0);
  const drivers = new Set(inRange.map((s) => s.staffId)).size;
  const rangeSpan = spanMin({ start: from, end: to });

  const rangeText = `${stamp(new Date(from)).slice(0, 10)} to ${stamp(new Date(Math.min(to, nowMs))).slice(0, 10)}`;
  const sub = `${SITE_NAME}, ${SITE_PLACE}  ·  ${RANGE_LABEL[period]}  ·  ${rangeText}  ·  Generated ${stamp(now)} MYT`;

  const wb = new ExcelJS.Workbook();
  wb.creator = "HICOM Charge";
  wb.created = now;
  wb.title = "HICOM Charge charging report";

  // ── Summary ────────────────────────────────────────────────────────────────
  const sum = wb.addWorksheet("Summary", {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: GREEN } },
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
  });
  header(sum, "HICOM Charge · Charging Report", sub, 7);

  const kpis: { label: string; value: number | string; fmt: string }[] = [
    { label: "Sessions", value: inRange.length, fmt: "#,##0" },
    { label: "Energy delivered (kWh)", value: totalKwh, fmt: "#,##0.0" },
    { label: "Charging time (hours)", value: totalMin / 60, fmt: "#,##0.0" },
    { label: "Drivers", value: drivers, fmt: "#,##0" },
    { label: "Average per session (kWh)", value: inRange.length ? totalKwh / inRange.length : 0, fmt: "#,##0.00" },
    { label: "Bay utilisation", value: util(totalMin, rangeSpan) ?? "n/a", fmt: "0.0%" },
  ];
  // Two rows of three tiles: label above, big number below.
  kpis.forEach((k, i) => {
    const r = 4 + Math.floor(i / 3) * 3;
    const c = 1 + (i % 3) * 2;
    sum.mergeCells(r, c, r, c + 1);
    sum.mergeCells(r + 1, c, r + 1, c + 1);
    const l = sum.getCell(r, c);
    l.value = k.label.toUpperCase();
    l.font = { size: 8, bold: true, color: { argb: MUTED } };
    l.alignment = { indent: 1, vertical: "bottom" };
    const v = sum.getCell(r + 1, c);
    v.value = k.value;
    v.numFmt = k.fmt;
    v.font = { size: 20, bold: true, color: { argb: NAVY } };
    v.alignment = { indent: 1, horizontal: "left", vertical: "middle" };
    for (const rr of [r, r + 1]) {
      for (const cc of [c, c + 1]) {
        const cell = sum.getCell(rr, cc);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA } };
        cell.border = {
          left: cc === c ? { style: "thick", color: { argb: GREEN } } : undefined,
        };
      }
    }
    sum.getRow(r).height = 18;
    sum.getRow(r + 1).height = 32;
  });
  sum.getRow(6).height = 8;
  sum.getRow(9).height = 14;

  const sec = sum.getCell(10, 1);
  sec.value = RANGE_LABEL[period];
  sec.font = { size: 12, bold: true, color: { argb: NAVY } };
  sum.getRow(10).height = 22;

  const perBucketDrivers = buckets.map((b) => {
    const set = new Set<number>();
    for (const s of inRange) {
      const t = s.startedAt.getTime();
      if (t >= b.start && t < b.end) set.add(s.staffId);
    }
    return set.size;
  });

  const bt = table(
    sum,
    11,
    [
      { header: "Period", key: "period", width: 20, total: "label" },
      { header: "Sessions", key: "sessions", width: 11, numFmt: "#,##0", total: "sum" },
      { header: "Drivers", key: "drivers", width: 11, numFmt: "#,##0", total: { value: drivers } },
      { header: "Energy (kWh)", key: "kwh", width: 16, numFmt: "#,##0.0", total: "sum" },
      { header: "Charging (h)", key: "hours", width: 14, numFmt: "#,##0.0", total: "sum" },
      {
        header: "Avg kWh / session",
        key: "avg",
        width: 16,
        numFmt: "#,##0.00",
        total: { value: inRange.length ? totalKwh / inRange.length : 0 },
      },
      { header: "Utilisation", key: "util", width: 13, numFmt: "0.0%", total: { value: util(totalMin, rangeSpan) } },
    ],
    buckets.map((b, i) => ({
      period: b.title,
      sessions: b.sessions,
      drivers: perBucketDrivers[i],
      kwh: b.kwh,
      hours: b.minutes / 60,
      avg: b.sessions ? b.kwh / b.sessions : 0,
      util: util(b.minutes, spanMin(b)),
    })),
    { totals: true },
  );
  dataBar(sum, 4, bt.first, bt.last);

  const note = sum.getCell(bt.next + 1, 1);
  note.value =
    "Utilisation is charging time as a share of the time all active bays were available. The current period is measured up to the time of this report. All times are Malaysian time (MYT).";
  note.font = { size: 9, italic: true, color: { argb: MUTED } };
  sum.mergeCells(bt.next + 1, 1, bt.next + 1, 7);
  note.alignment = { wrapText: true, vertical: "top" };
  sum.getRow(bt.next + 1).height = 28;

  // ── By driver ──────────────────────────────────────────────────────────────
  const drv = wb.addWorksheet("By driver", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
    properties: { tabColor: { argb: NAVY } },
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  header(drv, "Energy by driver", sub, 7);
  drv.pageSetup.printTitlesRow = "4:4";
  const byStaff = new Map<number, { name: string; plate: string; n: number; kwh: number; min: number }>();
  for (const s of inRange) {
    const r = byStaff.get(s.staffId) ?? { name: s.staffName, plate: s.plate, n: 0, kwh: 0, min: 0 };
    r.n += 1;
    r.kwh += s.energyKwh;
    r.min += s.durationMin;
    byStaff.set(s.staffId, r);
  }
  const staffRows = [...byStaff.values()].sort((a, b) => b.kwh - a.kwh);
  const dt = table(
    drv,
    4,
    [
      { header: "#", key: "rank", width: 6, numFmt: "0", align: "center" },
      { header: "Name", key: "name", width: 28, total: "label" },
      { header: "Plate", key: "plate", width: 13 },
      { header: "Sessions", key: "n", width: 11, numFmt: "#,##0", total: "sum" },
      { header: "Energy (kWh)", key: "kwh", width: 16, numFmt: "#,##0.0", total: "sum" },
      { header: "Charging (h)", key: "h", width: 14, numFmt: "#,##0.0", total: "sum" },
      { header: "Share of energy", key: "share", width: 16, numFmt: "0.0%", total: { value: totalKwh > 0 ? 1 : 0 } },
    ],
    staffRows.map((r, i) => ({
      rank: i + 1,
      name: r.name,
      plate: r.plate,
      n: r.n,
      kwh: r.kwh,
      h: r.min / 60,
      share: totalKwh > 0 ? r.kwh / totalKwh : 0,
    })),
    { totals: true, filter: true },
  );
  dataBar(drv, 5, dt.first, dt.last);

  // ── By bay ─────────────────────────────────────────────────────────────────
  const bay = wb.addWorksheet("By bay", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
    properties: { tabColor: { argb: NAVY } },
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  header(bay, "Energy by bay", sub, 6);
  bay.pageSetup.printTitlesRow = "4:4";
  const byBay = new Map<string, { name: string; n: number; kwh: number; min: number }>();
  // Every active bay is listed, including one nobody used: an idle bay is
  // exactly what this sheet is for spotting.
  for (const b of bays) byBay.set(b.chargePointId, { name: b.name, n: 0, kwh: 0, min: 0 });
  for (const s of inRange) {
    const r = byBay.get(s.chargerId) ?? { name: s.chargerName, n: 0, kwh: 0, min: 0 };
    r.n += 1;
    r.kwh += s.energyKwh;
    r.min += s.durationMin;
    byBay.set(s.chargerId, r);
  }
  const bayRows = [...byBay.entries()].sort((a, b) => b[1].kwh - a[1].kwh);
  const yt = table(
    bay,
    4,
    [
      { header: "Bay", key: "name", width: 22, total: "label" },
      { header: "Charger ID", key: "id", width: 22 },
      { header: "Sessions", key: "n", width: 11, numFmt: "#,##0", total: "sum" },
      { header: "Energy (kWh)", key: "kwh", width: 16, numFmt: "#,##0.0", total: "sum" },
      { header: "Charging (h)", key: "h", width: 14, numFmt: "#,##0.0", total: "sum" },
      { header: "Utilisation", key: "u", width: 13, numFmt: "0.0%", total: { value: util(totalMin, rangeSpan) } },
    ],
    bayRows.map(([id, r]) => ({
      name: r.name,
      id,
      n: r.n,
      kwh: r.kwh,
      h: r.min / 60,
      u: util(r.min, rangeSpan, 1),
    })),
    { totals: true },
  );
  dataBar(bay, 4, yt.first, yt.last);

  // ── Sessions ───────────────────────────────────────────────────────────────
  const ses = wb.addWorksheet("Sessions", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
    properties: { tabColor: { argb: NAVY } },
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  header(ses, "Charging sessions", sub, 10);
  ses.pageSetup.printTitlesRow = "4:4";
  table(
    ses,
    4,
    [
      { header: "Started (MYT)", key: "start", width: 18, numFmt: "dd mmm yyyy hh:mm", align: "left" },
      { header: "Ended (MYT)", key: "end", width: 18, numFmt: "dd mmm yyyy hh:mm", align: "left" },
      { header: "Name", key: "name", width: 26, total: "label" },
      { header: "Plate", key: "plate", width: 12 },
      { header: "Bay", key: "bay", width: 18 },
      { header: "Duration (min)", key: "dur", width: 14, numFmt: "#,##0", total: "sum" },
      { header: "Energy (kWh)", key: "kwh", width: 14, numFmt: "#,##0.00", total: "sum" },
      { header: "Peak (kW)", key: "peak", width: 11, numFmt: "#,##0.0" },
      { header: "Status", key: "status", width: 14, align: "center" },
      { header: "Reference", key: "ref", width: 24 },
    ],
    inRange.map((s) => ({
      start: myt(s.startedAt),
      end: s.endedAt ? myt(s.endedAt) : null,
      name: s.staffName,
      plate: s.plate,
      bay: s.chargerName,
      dur: Math.round(s.durationMin),
      kwh: s.energyKwh,
      peak: s.peakKw,
      status: STATUS_LABEL[s.status] ?? s.status,
      ref: s.transactionRef,
    })),
    // SUBTOTAL in the totals row follows the filter, so filtering to one
    // person gives that person's total.
    { totals: true, filter: true },
  );

  return Buffer.from(await wb.xlsx.writeBuffer());
}
