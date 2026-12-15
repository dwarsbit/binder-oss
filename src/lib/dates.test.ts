import { activate } from "@scholarkit/i18n";
import { afterEach, describe, expect, it } from "vitest";
import {
  dateBounds,
  dateKey,
  dateLabel,
  dateText,
  livedText,
  parseDate,
  readTypedDate,
  writeDate,
} from "./dates";

describe("EDTF dates", () => {
  it("reads and writes days, months, seasons, years and spans", () => {
    for (const text of [
      "1574-10-03",
      "1566-08",
      "1572",
      "1566-23",
      "1566~",
      "1573?",
      "1566-08%",
      "1572-12/1573-07",
      "../1576",
      "1533/..",
      "-0399",
    ])
      expect(writeDate(parseDate(text)!)).toBe(text);
  });

  it("refuses what isn't a date", () => {
    for (const text of [
      "",
      "1566-13",
      "1566-02-30",
      "1573/1572",
      "../..",
      "late 1566",
      "66",
    ])
      expect(parseDate(text)).toBeNull();
  });

  it("sorts by the start, and an open start by the end", () => {
    const keys = ["1572-12/1573-07", "1572", "1572-07", "1566-22", "../1570"].map(
      (text) => dateKey(parseDate(text)!),
    );
    expect(keys).toEqual([15721201, 15720101, 15720701, 15660601, 15700101]);
  });

  it("gives the first and last day for an export", () => {
    expect(dateBounds(parseDate("1572-12/1573-07")!)).toEqual({
      start: "1572-12-01",
      end: "1573-07-31",
    });
    expect(dateBounds(parseDate("1566-23")!)).toEqual({
      start: "1566-09-01",
      end: "1566-11-30",
    });
  });

  it("shows a date as the timeline does", () => {
    expect(dateLabel(parseDate("1566-08-10")!)).toEqual({
      main: "10 Aug 1566",
      sub: "",
    });
    expect(dateLabel(parseDate("1566-08~")!)).toEqual({
      main: "Aug 1566",
      sub: "about",
    });
    expect(dateLabel(parseDate("1572-12/1573-07")!)).toEqual({
      main: "Dec 1572",
      sub: "to Jul 1573",
    });
    expect(dateText(parseDate("1566-22")!)).toBe("Summer 1566");
    expect(dateText(parseDate("-0399")!)).toBe("400 BC");
    expect(livedText(parseDate("1533/1584")!)).toBe("1533 – 1584");
    expect(livedText(parseDate("../1576")!)).toBe("died 1576");
  });
});

describe("dates as you type them", () => {
  it("reads what a source writes", () => {
    expect(readTypedDate("1566")).toBe("1566");
    expect(readTypedDate("c. 1566")).toBe("1566~");
    expect(readTypedDate("1573?")).toBe("1573?");
    expect(readTypedDate("spring 1566")).toBe("1566-21");
    expect(readTypedDate("late summer 1566")).toBe("1566-22~");
    expect(readTypedDate("Aug 1566")).toBe("1566-08");
    expect(readTypedDate("10 August 1566")).toBe("1566-08-10");
    expect(readTypedDate("August 10, 1566")).toBe("1566-08-10");
    expect(readTypedDate("3rd October 1574")).toBe("1574-10-03");
    expect(readTypedDate("1566–1568")).toBe("1566/1568");
    expect(readTypedDate("1566-68")).toBe("1566/1568");
    expect(readTypedDate("Dec 1572 to Jul 1573")).toBe("1572-12/1573-07");
    expect(readTypedDate("from 1572 until 1576")).toBe("1572/1576");
    expect(readTypedDate("10 to 12 August 1566")).toBe("1566-08-10/1566-08-12");
    expect(readTypedDate("399 BC")).toBe("-0398");
    expect(readTypedDate("1574-10-03")).toBe("1574-10-03");
  });

  it("refuses what it can't read", () => {
    for (const text of [
      "",
      "soon",
      "the year of the siege",
      "31 Feb 1566",
      "1576 to 1572",
    ])
      expect(readTypedDate(text)).toBeNull();
  });
});

describe("dates in the interface language", () => {
  afterEach(() => activate("en"));

  it("reads months and seasons as Dutch, German, French and Spanish write them", () => {
    activate("nl");
    expect(readTypedDate("10 aug 1566")).toBe("1566-08-10");
    expect(readTypedDate("voorjaar 1566")).toBe("1566-21");
    activate("de");
    expect(readTypedDate("10. Aug. 1566")).toBe("1566-08-10");
    expect(readTypedDate("3. Oktober 1574")).toBe("1574-10-03");
    activate("fr");
    expect(readTypedDate("10 août 1566")).toBe("1566-08-10");
    expect(readTypedDate("printemps 1566")).toBe("1566-21");
    activate("es");
    expect(readTypedDate("10 ago 1566")).toBe("1566-08-10");
    expect(readTypedDate("10 de agosto de 1566")).toBe("1566-08-10");
  });
});
