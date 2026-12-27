import { describe, expect, it } from "vitest";
import {
  deleteColumns,
  deleteRows,
  insertColumn,
  insertRows,
  NAMES,
  setCells,
  setType,
  withData,
  withTable,
} from "./edit.js";
import {
  emptyColumns,
  filledRows,
  LIMITS,
  NO_DESIGN,
  NO_LABELS,
  NO_STYLE,
  rowCount,
  type Chart,
} from "./model.js";
import { suggest } from "./suggest.js";
import { readTable } from "./table.js";

const TABLE = "Group\tMass\tYear\nA\t1.5\t2001\nB\t2.5\t2002\nA\t3\t2003";
const columns = () => readTable(TABLE)!.columns;
const chart = (own = columns()): Chart => ({
  id: "c",
  name: "",
  columns: own,
  design: suggest(own),
  style: NO_STYLE,
  labels: NO_LABELS,
});
const cells = (own: Chart["columns"]) => own.map((column) => column.cells);

describe("typing in a table", () => {
  it("changes one cell and leaves the old table as it was", () => {
    const old = columns();
    const next = setCells(old, 1, 1, [["9"]]);
    expect(next[1].cells).toEqual(["1.5", "9", "3"]);
    expect(old[1].cells).toEqual(["1.5", "2.5", "3"]);
    // Columns that don't change stay the same objects, so only one redraws.
    expect(next[0]).toBe(old[0]);
  });

  it("grows for a block at the edge, names included", () => {
    const next = setCells(columns(), NAMES, 3, [
      ["Height", "Note"],
      ["10", "a"],
      ["11", "b"],
      ["12", "c"],
      ["13", "d"],
    ]);
    expect(next.map(({ name }) => name)).toEqual([
      "Group",
      "Mass",
      "Year",
      "Height",
      "Note",
    ]);
    expect(rowCount({ columns: next })).toBe(4);
    expect(next[3].type).toBe("number");
    expect(next[0].cells).toEqual(["A", "B", "A", ""]);
  });

  it("knows numbers as they come, and one wrong cell doesn't change that", () => {
    let own = emptyColumns(2, 5);
    own = setCells(own, 0, 0, [["1"], ["2"], ["3"]]);
    expect(own[0].type).toBe("number");
    own = setCells(own, 3, 0, [["about 4"]]);
    expect(own[0].type).toBe("number");
    own = setCells(own, 0, 0, [["a"], ["b"], ["c"]]);
    expect(own[0].type).toBe("text");
  });

  it("keeps a type that someone chose", () => {
    const table = columns();
    const own = setType(table, table[2].id, "text");
    expect(setCells(own, 0, 2, [["1999"]])[2].type).toBe("text");
  });

  it("never grows past the most Chart takes", () => {
    const next = setCells(columns(), LIMITS.rows - 1, 0, [["x"], ["y"], ["z"]]);
    expect(rowCount({ columns: next })).toBe(LIMITS.rows);
    expect(insertRows(next, 0)).toBe(next);
  });
});

describe("rows and columns", () => {
  it("come and go", () => {
    expect(cells(insertRows(columns(), 1))[0]).toEqual(["A", "", "B", "A"]);
    expect(cells(deleteRows(columns(), 0, 1))[1]).toEqual(["3"]);
    expect(insertColumn(columns(), 1).map(({ name }) => name)).toEqual([
      "Group",
      "",
      "Mass",
      "Year",
    ]);
    expect(deleteColumns(columns(), 0, 1).map(({ name }) => name)).toEqual(["Year"]);
  });

  it("leave a column to type in when the last ones go", () => {
    const left = deleteColumns(columns(), 0, 2);
    expect(left).toHaveLength(1);
    expect(filledRows(left)).toBe(0);
  });
});

describe("the chart of a changed table", () => {
  it("is picked again until someone changes it", () => {
    const empty = { ...chart(emptyColumns()), design: NO_DESIGN };
    const next = withTable(empty, columns());
    expect(next.design).toEqual(suggest(next.columns));

    const picked = chart();
    const own = { ...picked, design: { ...picked.design, counts: true } };
    const grown = withTable(own, setCells(own.columns, 3, 0, [["C", "4", "2004"]]));
    expect(grown.design).toEqual(own.design);
  });

  it("lets go of a column that is gone", () => {
    const own = chart();
    const [group] = own.columns;
    const colored = {
      ...own,
      design: { ...own.design, color: group.id, counts: true },
    };
    expect(
      withTable(colored, deleteColumns(own.columns, 0, 0)).design.color,
    ).toBeNull();
  });

  it("finds the columns of a newer table by their names", () => {
    const own = chart();
    const styled = { ...own, design: { ...own.design, counts: true } };
    const newer = readTable("Mass\tGroup\tYear\n5\tB\t2005\n6\tC\t2006")!.columns;
    const next = withData(styled, newer, { kind: "table", name: "", mark: "m" });
    expect(next.design).toEqual(styled.design);
    expect(next.columns.map(({ id }) => id)).toEqual(
      [1, 0, 2].map((at) => own.columns[at].id),
    );
    expect(next.source?.mark).toBe("m");
  });
});
