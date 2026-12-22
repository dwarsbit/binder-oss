import { describe, expect, it } from "vitest";
import { moved, placeAt } from "./reorder";

describe("reordering rows", () => {
  it("moves an entry down and up", () => {
    expect(moved(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moved(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(moved(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("lands on the nearest place, and stays among the rows it may go to", () => {
    const tops = [0, 29, 58, 110, 139];
    expect(placeAt(tops, -50)).toBe(0);
    expect(placeAt(tops, 40)).toBe(1);
    expect(placeAt(tops, 48)).toBe(2);
    expect(placeAt(tops, 900)).toBe(4);
    expect(placeAt(tops, 900, 0, 2)).toBe(2);
    expect(placeAt(tops, 0, 3, 4)).toBe(3);
  });
});
