import { currentLanguage, msg, t } from "@scholarkit/i18n";

/**
 * Dates on the timeline, written as the Extended Date/Time Format
 * (EDTF) writes them, as far as Binder needs it: a day, month, season or
 * year, about (`~`) or uncertain (`?`), and a span of two of them. See
 * "Dates" in `docs/format.md`.
 */

/** One end of a date: a year, maybe with a month or a season, and a day. */
export interface DatePoint {
  /** The year; 0 is 1 BC, -1 is 2 BC. */
  year: number;
  /** 1–12; absent for a year or a season. */
  month?: number;
  day?: number;
  /** 21 spring, 22 summer, 23 autumn, 24 winter. */
  season?: number;
  approximate?: boolean;
  uncertain?: boolean;
}

/** A date read: one point, or a span from one to the other. Either end may be open. */
export interface EdtfDate {
  start: DatePoint | null;
  end: DatePoint | null;
}

const POINT = /^(-?\d{4})(?:-(\d{2})(?:-(\d{2}))?)?([?~%])?$/;

function readPoint(text: string): DatePoint | null {
  const found = POINT.exec(text);
  if (!found) return null;
  const year = Number(found[1]);
  const second = found[2] ? Number(found[2]) : undefined;
  const day = found[3] ? Number(found[3]) : undefined;
  const mark = found[4];
  const point: DatePoint = { year };
  if (second !== undefined) {
    if (second >= 21 && second <= 24 && day === undefined) point.season = second;
    else if (second >= 1 && second <= 12) point.month = second;
    else return null;
  }
  if (day !== undefined) {
    if (day < 1 || day > daysIn(year, second ?? 1)) return null;
    point.day = day;
  }
  if (mark === "~" || mark === "%") point.approximate = true;
  if (mark === "?" || mark === "%") point.uncertain = true;
  return point;
}

function daysIn(year: number, month: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month, 0);
  return date.getUTCDate();
}

/** An EDTF date as Binder reads it, or null when it can't. */
export function parseDate(text: string | undefined | null): EdtfDate | null {
  const value = text?.trim();
  if (!value) return null;
  if (!value.includes("/")) {
    const point = readPoint(value);
    return point ? { start: point, end: point } : null;
  }
  const [from, to, ...rest] = value.split("/");
  if (rest.length) return null;
  const start = from === ".." || from === "" ? null : readPoint(from);
  const end = to === ".." || to === "" ? null : readPoint(to);
  if ((from !== ".." && from !== "" && !start) || (to !== ".." && to !== "" && !end))
    return null;
  if (!start && !end) return null;
  if (start && end && pointKey(end, true) < pointKey(start, false)) return null;
  return { start, end };
}

/** Writes a date back as EDTF. */
export function writeDate(date: EdtfDate): string {
  const point = (p: DatePoint | null) => {
    if (!p) return "..";
    const year = (p.year < 0 ? "-" : "") + String(Math.abs(p.year)).padStart(4, "0");
    const pad = (n: number) => String(n).padStart(2, "0");
    const middle = p.season ? `-${p.season}` : p.month ? `-${pad(p.month)}` : "";
    const day = p.day && p.month ? `-${pad(p.day)}` : "";
    const mark =
      p.approximate && p.uncertain ? "%" : p.approximate ? "~" : p.uncertain ? "?" : "";
    return `${year}${middle}${day}${mark}`;
  };
  if (date.start && date.end && samePoint(date.start, date.end))
    return point(date.start);
  return `${point(date.start)}/${point(date.end)}`;
}

const samePoint = (a: DatePoint, b: DatePoint) =>
  a.year === b.year &&
  a.month === b.month &&
  a.day === b.day &&
  a.season === b.season &&
  !!a.approximate === !!b.approximate &&
  !!a.uncertain === !!b.uncertain;

/** Whether a date runs from one point to another. */
export const isSpan = (date: EdtfDate) =>
  !date.start || !date.end || !samePoint(date.start, date.end);

/** The months a season starts and ends in, in the northern hemisphere. */
const SEASON_MONTHS: Record<number, [number, number]> = {
  21: [3, 5],
  22: [6, 8],
  23: [9, 11],
  24: [12, 12],
};

/** A point as a number that sorts: its first day, or with `last`, its last. */
function pointKey(p: DatePoint, last: boolean): number {
  const month =
    p.month ?? (p.season ? SEASON_MONTHS[p.season][last ? 1 : 0] : last ? 12 : 1);
  const day = p.day ?? (last ? daysIn(p.year, month) : 1);
  return p.year * 10000 + month * 100 + day;
}

/** Where a date goes on the timeline: its start, or its end when the start is open. */
export function dateKey(date: EdtfDate): number {
  return date.start ? pointKey(date.start, false) : pointKey(date.end!, false);
}

/** The year a date starts in, as the timeline groups it. */
export const startYear = (date: EdtfDate) => (date.start ?? date.end)!.year;
/** The year a date ends in. */
export const endYear = (date: EdtfDate) => (date.end ?? date.start)!.year;

/** The first and last day a date may mean, as `YYYY-MM-DD`, for an export. */
export function dateBounds(date: EdtfDate): { start: string; end: string } {
  const day = (key: number) => {
    const year = Math.trunc(key / 10000);
    const rest = Math.abs(key % 10000);
    const pad = (n: number, w = 2) => String(n).padStart(w, "0");
    return `${year < 0 ? "-" : ""}${pad(Math.abs(year), 4)}-${pad(Math.trunc(rest / 100))}-${pad(rest % 100)}`;
  };
  return {
    start: date.start ? day(pointKey(date.start, false)) : "",
    end: date.end ? day(pointKey(date.end, true)) : "",
  };
}

// ---------- Shown ----------

const SEASONS: Record<number, string> = {
  21: msg("Spring {year}"),
  22: msg("Summer {year}"),
  23: msg("Autumn {year}"),
  24: msg("Winter {year}"),
};

/** Formats in the interface language; English as days come first, as in “10 Aug 1566”. */
const locale = () => {
  const language = currentLanguage();
  return language === "en" ? "en-GB" : language;
};

/** A year as shown: 1566, or 399 BC. */
function yearLabel(year: number): string {
  return year > 0 ? String(year) : t("{year} BC", { year: 1 - year });
}

/** A point as shown: “10 Aug 1566”, “Aug 1566”, “Summer 1566” or “1566”. */
export function pointLabel(p: DatePoint): string {
  if (p.season) return t(SEASONS[p.season], { year: yearLabel(p.year) });
  if (!p.month) return yearLabel(p.year);
  const date = new Date(0);
  date.setUTCFullYear(p.year > 0 ? p.year : 1 - p.year, p.month - 1, p.day ?? 1);
  const shown = new Intl.DateTimeFormat(locale(), {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    ...(p.day ? { day: "numeric" } : {}),
  }).format(date);
  return p.year > 0 ? shown : t("{date} BC", { date: shown });
}

/** How sure a point is, as shown under it: “about”, “uncertain”, or nothing. */
function sureness(p: DatePoint | null): string {
  if (!p) return "";
  if (p.approximate && p.uncertain) return t("about, uncertain");
  if (p.approximate) return t("about");
  if (p.uncertain) return t("uncertain");
  return "";
}

/**
 * A date as the timeline shows it: the start, and under it how sure it is
 * or where a span ends. “10 Aug 1566”; “Aug 1566”, “about”; “Dec 1572”,
 * “to Jul 1573”.
 */
export function dateLabel(date: EdtfDate): { main: string; sub: string } {
  if (!date.start)
    return { main: t("until {date}", { date: pointLabel(date.end!) }), sub: "" };
  const main = pointLabel(date.start);
  if (!date.end) return { main, sub: t("onwards") };
  if (samePoint(date.start, date.end)) return { main, sub: sureness(date.start) };
  return { main, sub: t("to {date}", { date: pointLabel(date.end) }) };
}

/** A date on one line: “10 Aug 1566”, “about Aug 1566”, “Dec 1572 – Jul 1573”. */
export function dateText(date: EdtfDate): string {
  if (date.start && date.end && samePoint(date.start, date.end)) {
    const sure = sureness(date.start);
    return sure ? `${pointLabel(date.start)} (${sure})` : pointLabel(date.start);
  }
  return `${date.start ? pointLabel(date.start) : "…"} – ${date.end ? pointLabel(date.end) : "…"}`;
}

/** When a person lived: “1533 – 1584”, “died 1576”, “born 1533”. */
export function livedText(date: EdtfDate): string {
  if (!date.start) return t("died {year}", { year: pointLabel(date.end!) });
  if (!date.end) return t("born {year}", { year: pointLabel(date.start) });
  return dateText(date);
}

// ---------- Read from what you type ----------

/** Month names and their numbers, in English and the interface language, lower case. */
function monthNames(): Map<string, number> {
  const names = new Map<string, number>();
  for (const language of new Set(["en", currentLanguage()])) {
    for (const style of ["long", "short"] as const) {
      const format = new Intl.DateTimeFormat(language, {
        month: style,
        timeZone: "UTC",
      });
      for (let month = 1; month <= 12; month++) {
        const name = format
          .format(new Date(Date.UTC(2001, month - 1, 15)))
          .toLowerCase()
          .replace(/\.$/, "");
        names.set(name, month);
        names.set(name.normalize("NFD").replace(/[̀-ͯ]/g, ""), month);
      }
    }
  }
  names.set("sept", 9);
  return names;
}

const SEASON_WORDS: Record<string, number> = {
  spring: 21,
  summer: 22,
  autumn: 23,
  fall: 23,
  winter: 24,
  voorjaar: 21,
  lente: 21,
  zomer: 22,
  herfst: 23,
  najaar: 23,
  frühling: 21,
  frühjahr: 21,
  sommer: 22,
  herbst: 23,
  printemps: 21,
  été: 22,
  automne: 23,
  hiver: 24,
  primavera: 21,
  verano: 22,
  otoño: 23,
  invierno: 24,
};

const ABOUT =
  /^(?:c\.|ca\.?|circa|about|around|approx\.?|omstreeks|rond|ongeveer|um|etwa|vers|environ|hacia|aprox\.?)\s+/i;
const PARTS =
  /^(?:early|mid|late|begin|eind|midden|anfang|mitte|ende|début|fin|principios|mediados|finales)(?:\s+of)?\s+/i;
const BC = /\s*(?:bc|bce|v\.?\s?chr\.?|v\.?\s?chr|av\.?\s?j\.?-?c\.?|a\.?\s?c\.?)$/i;
const AD = /^(?:ad|ce)\s+|\s+(?:ad|ce|n\.?\s?chr\.?)$/i;

/** One end of a date as typed: “10 August 1566”, “Aug 1566”, “late summer 1566”, “1566?”. */
function readTypedPoint(typed: string, months: Map<string, number>): DatePoint | null {
  let text = typed.trim().replace(/,/g, " ").replace(/\s+/g, " ");
  const point: Partial<DatePoint> = {};
  if (/\?$/.test(text)) {
    point.uncertain = true;
    text = text.replace(/\s*\?$/, "");
  }
  if (/~$/.test(text)) {
    point.approximate = true;
    text = text.replace(/\s*~$/, "");
  }
  if (ABOUT.test(text)) {
    point.approximate = true;
    text = text.replace(ABOUT, "");
  }
  if (PARTS.test(text)) {
    point.approximate = true;
    text = text.replace(PARTS, "");
  }
  let bc = false;
  if (BC.test(text)) {
    bc = true;
    text = text.replace(BC, "");
  }
  text = text.replace(AD, "").trim();
  // EDTF itself: 1566-08-10, 1566-08, 1566.
  const edtf = readPoint(text);
  if (edtf && !bc) return { ...edtf, ...point };
  const words = text.toLowerCase().split(" ").filter(Boolean);
  const numbers = words.filter((word) =>
    /^\d{1,4}(?:st|nd|rd|th|e|er)?\.?$/.test(word),
  );
  if (!numbers.length || numbers.length > 2) return null;
  const yearWord = numbers[numbers.length - 1];
  if (!/^\d{1,4}$/.test(yearWord)) return null;
  const year = Number(yearWord);
  const result: DatePoint = { year: bc ? 1 - year : year, ...point };
  for (const word of words) {
    if (word === yearWord) continue;
    const bare = word.replace(/\.$/, "");
    const day = /^(\d{1,2})(?:st|nd|rd|th|e|er)?$/.exec(bare);
    if (SEASON_WORDS[bare] !== undefined) result.season = SEASON_WORDS[bare];
    else if (months.has(bare)) result.month = months.get(bare);
    else if (day && Number(day[1]) >= 1 && Number(day[1]) <= 31)
      result.day = Number(day[1]);
    else if (["of", "de", "van", "the", "der", "del"].includes(bare)) continue;
    else return null;
  }
  if (result.day && !result.month) return null;
  if (result.season && (result.month || result.day)) return null;
  if (result.day && result.month && result.day > daysIn(result.year, result.month))
    return null;
  return result;
}

const SPAN =
  /\s*(?:–|—|\s-\s|\bto\b|\buntil\b|\btill\b|\btot\b|\bbis\b|\bau\b|\bà\b|\bhasta\b|\ba\b)\s*/i;

/**
 * A date as you type it, as your source writes it, read as EDTF: “1566”,
 * “c. 1566”, “spring 1566”, “10 August 1566”, “Dec 1572 to Jul 1573”,
 * “1566–1568”, “399 BC”. Null when it can't be read.
 */
export function readTypedDate(typed: string): string | null {
  const text = typed.trim();
  if (!text) return null;
  const exact = parseDate(text);
  if (exact) return writeDate(exact);
  const months = monthNames();
  // “from … to …”, “between … and …”.
  const unwrapped = text
    .replace(/^(?:from|van|von|de|du|desde)\s+/i, "")
    .replace(
      /^(?:between|tussen|zwischen|entre)\s+(.+?)\s+(?:and|en|und|et|y)\s+(.+)$/i,
      "$1 – $2",
    );
  // 1566-1568 with no spaces: a span of years, as no month is over 12.
  const years = /^(-?\d{3,4})\s*[-–—]\s*(\d{2,4})$/.exec(unwrapped);
  if (years) {
    const start = Number(years[1]);
    const endText = years[2];
    const end =
      endText.length < years[1].length
        ? Number(years[1].slice(0, years[1].length - endText.length) + endText)
        : Number(endText);
    if (end > start) return writeDate({ start: { year: start }, end: { year: end } });
  }
  const parts = unwrapped.split(SPAN);
  if (parts.length === 2) {
    const end = readTypedPoint(parts[1], months);
    const first = parts[0].trim();
    // “10 to 12 August 1566”, “Aug to Sep 1566”: the start takes what the end has.
    let start =
      end && /^\d{1,2}$/.test(first)
        ? end.month && Number(first) <= daysIn(end.year, end.month)
          ? { year: end.year, month: end.month, day: Number(first) }
          : null
        : readTypedPoint(first, months);
    if (!start && end && !/^\d+$/.test(first))
      start = readTypedPoint(`${first} ${end.year}`, months);
    if (!start || !end) return null;
    const date = { start, end };
    return pointKey(end, true) < pointKey(start, false) ? null : writeDate(date);
  }
  if (parts.length > 2) return null;
  const point = readTypedPoint(unwrapped, months);
  return point ? writeDate({ start: point, end: point }) : null;
}
