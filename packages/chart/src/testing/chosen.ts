// The test that goes along with a chart: what someone chose for it, and which others they tried.

import { LIMITS, type Chart, type Column } from "../model.js";
import {
  ASKS,
  MOST_MORE,
  NO_CHOICE,
  type Data,
  type TestChoice,
  type Tried,
} from "./question.js";
import type { Result } from "./result.js";
import { aboutOf, IN_ENGLISH, type Say } from "./words.js";

/** More than this in the list of what was tested says nothing new. */
const MOST_TRIED = 100;

/** The columns that a test compares, which make it another test. */
function columnsOf(data: Data): Column[] {
  switch (data.is) {
    case "groups":
      return [data.measure, data.factor];
    case "moments":
      return data.measure ? [data.measure] : [];
    case "cells":
      return [data.measure, ...data.factors];
    case "numbers":
      return [data.y, ...data.x];
    case "counts":
      return data.factors;
    case "items":
      return data.columns;
  }
}

/**
 * The chart with its test in the list of what was tested. Another way to calculate the same
 * comparison takes the place of the first one: only a new comparison is a new chance of luck.
 */
export function withTried(
  tried: Tried[] | undefined,
  result: Result,
  say: Say = IN_ENGLISH,
): Tried[] {
  const list = tried ?? [];
  // How well questions go together has no p.
  if (!Number.isFinite(result.p)) return list;
  const { data } = result;
  const names = data.is === "moments" ? data.names : [];
  const key = [data.ask, ...columnsOf(data).map(({ id }) => id), ...names].join(" ");
  const one = { key: key.slice(0, 400), what: aboutOf(result, say), p: result.p };
  const at = list.findIndex((other) => other.key === one.key);
  return at < 0 ? [...list, one].slice(-MOST_TRIED) : list.with(at, one);
}

/** What someone chose, for the columns that are there now. */
const kept = (choice: TestChoice, columns: Column[]): TestChoice =>
  choice.more.every((id) => columns.some((column) => column.id === id))
    ? choice
    : {
        ...choice,
        more: choice.more.filter((id) => columns.some((column) => column.id === id)),
      };

/** A chart's test after a change to its table. */
export const testWith = ({ test }: Chart, columns: Column[]): Pick<Chart, "test"> =>
  test ? { test: kept(test, columns) } : {};

/** Reads a test from outside. Like the chart it comes with, it can be anything. */
export function readTest(value: unknown, columns: Column[]): TestChoice | undefined {
  if (value === null || typeof value !== "object") return undefined;
  const own = value as Record<string, unknown>;
  const more = Array.isArray(own.more)
    ? own.more.filter((id): id is string => typeof id === "string")
    : [];
  return kept(
    {
      ask: ASKS.find((ask) => ask === own.ask) ?? NO_CHOICE.ask,
      same: typeof own.same === "boolean" ? own.same : NO_CHOICE.same,
      ranks: own.ranks === true,
      more: [...new Set(more.slice(0, LIMITS.columns))].slice(0, MOST_MORE),
    },
    columns,
  );
}

export function readTried(value: unknown): Tried[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value.slice(0, MOST_TRIED).flatMap((one): Tried[] => {
    const own = (one ?? {}) as Record<string, unknown>;
    return typeof own.key === "string" &&
      typeof own.what === "string" &&
      typeof own.p === "number" &&
      own.p >= 0 &&
      own.p <= 1
      ? [{ key: own.key.slice(0, 400), what: own.what.slice(0, 300), p: own.p }]
      : [];
  });
  return list.length ? list : undefined;
}
