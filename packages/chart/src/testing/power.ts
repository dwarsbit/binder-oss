// How many people a study needs, and what a study of some size would find.

import { fAt, normalBelow, shiftedAbove, shiftedBeyond, tAt } from "./distributions.js";

/** What someone wants to find out. */
export const STUDIES = ["two", "same", "groups", "link"] as const;
export type Study = (typeof STUDIES)[number];

/** Small, medium and large, after Cohen: d for two, dz for the same people, f, and r. */
export const EFFECTS: Record<Study, readonly [number, number, number]> = {
  two: [0.2, 0.5, 0.8],
  same: [0.2, 0.5, 0.8],
  groups: [0.1, 0.25, 0.4],
  link: [0.1, 0.3, 0.5],
};

/**
 * How often a study finds what is there, with p below .05. `n` is the number in each group, or of
 * all people where there are no groups.
 */
export function power(study: Study, effect: number, n: number, groups = 3): number {
  switch (study) {
    case "two": {
      const df = 2 * n - 2;
      return shiftedBeyond(tAt(0.05, df), df, effect * Math.sqrt(n / 2));
    }
    case "same":
      return shiftedBeyond(tAt(0.05, n - 1), n - 1, effect * Math.sqrt(n));
    case "groups": {
      const [df1, df2] = [groups - 1, groups * (n - 1)];
      return shiftedAbove(fAt(0.05, df1, df2), df1, df2, effect ** 2 * n * groups);
    }
    case "link": {
      const limit = tAt(0.05, n - 2);
      const least = Math.sqrt(limit ** 2 / (limit ** 2 + n - 2));
      const real = Math.atanh(effect) + effect / (2 * (n - 1));
      const root = Math.sqrt(n - 3);
      return (
        normalBelow((real - Math.atanh(least)) * root) +
        normalBelow((-real - Math.atanh(least)) * root)
      );
    }
  }
}

/** The fewest each study can do with. */
const LEAST: Record<Study, number> = { two: 2, same: 2, groups: 2, link: 4 };
const MOST = 1_000_000;

/** How many people it takes to find an effect this often; null when it takes more than a million. */
export function peopleNeeded(
  study: Study,
  effect: number,
  often = 0.8,
  groups = 3,
): number | null {
  let low = LEAST[study];
  if (power(study, effect, low, groups) >= often) return low;
  let high = low * 2;
  while (power(study, effect, high, groups) < often) {
    low = high;
    high *= 2;
    if (high > MOST) return null;
  }
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (power(study, effect, middle, groups) < often) low = middle;
    else high = middle;
  }
  return high;
}
