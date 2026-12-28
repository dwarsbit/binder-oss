// What p means, shown instead of told: the same table with its groups shuffled, many times over. If
// chance alone gives a gap this large often, the real one says little.

import type { Result } from "./result.js";
import { chiSquare, mean, ranksOf as ranked, total } from "./tests.js";

const ranksOf = (values: number[]): number[] => ranked(values).ranks;

export interface Shuffles {
  /**
   * - gap: the difference between two groups, or what people changed on average
   * - spread: how far several groups or moments lie apart
   * - link: how closely two numbers go together
   * - parts: how much the parts differ between groups with names
   */
  of: "gap" | "spread" | "link" | "parts";
  /** By the order of the values. */
  ranks: boolean;
  /** What the table itself gives. */
  own: number;
  /** What each shuffle gave. */
  found: number[];
  /** How many of those were as large as the table's own, or larger. */
  as: number;
}

const MANY = 10_000;
/** With more rows, fewer shuffles: a page can't wait longer. */
const manyFor = (rows: number) => (rows > 2_000 ? 1_000 : MANY);

type Chance = () => number;

function shuffle(list: number[], chance: Chance) {
  for (let at = list.length - 1; at > 0; at--) {
    const other = Math.floor(chance() * (at + 1));
    [list[at], list[other]] = [list[other], list[at]];
  }
}

function repeated(
  of: Shuffles["of"],
  ranks: boolean,
  rows: number,
  own: number,
  once: () => number,
): Shuffles {
  const found = Array.from({ length: manyFor(rows) }, once);
  // The same sum in another order can differ in its last digit.
  const least = Math.abs(own) * (1 - 1e-9);
  return {
    of,
    ranks,
    own,
    found,
    as: found.filter((v) => Math.abs(v) >= least).length,
  };
}

/** How far the means of groups lie apart: 0 when they are the same. */
function apart(values: number[], sizes: number[], middle: number): number {
  let sum = 0;
  let from = 0;
  for (const size of sizes) {
    let own = 0;
    for (let n = 0; n < size; n++) own += values[from + n];
    sum += size * (own / size - middle) ** 2;
    from += size;
  }
  return sum;
}

/**
 * Shuffles the table of an answer. Null where shuffling can't show what the test does, such as with
 * two things at once.
 */
export function shufflesOf(
  result: Result,
  chance: Chance = Math.random,
): Shuffles | null {
  const { data } = result;
  if (result.is === "groups" && data.is === "groups") {
    if (data.others.length) return null;
    const ranks = result.test === "mann-whitney" || result.test === "kruskal";
    const values = ranks ? ranksOf(data.groups.flat()) : data.groups.flat();
    const sizes = data.groups.map(({ length }) => length);
    const [first] = sizes;
    const all = total(values);
    const measured = (list: number[]) => {
      if (sizes.length > 2) return apart(list, sizes, all / list.length);
      let own = 0;
      for (let n = 0; n < first; n++) own += list[n];
      return own / first - (all - own) / (list.length - first);
    };
    const mixed = [...values];
    return repeated(
      sizes.length > 2 ? "spread" : "gap",
      ranks,
      values.length,
      measured(values),
      () => {
        shuffle(mixed, chance);
        return measured(mixed);
      },
    );
  }
  if (data.is === "moments") {
    const ranks = result.test === "wilcoxon" || result.test === "friedman";
    const people = data.moments[0].map((_, n) => data.moments.map((one) => one[n]));
    if (data.moments.length === 2) {
      // Without a change, everyone's went up as easily as it went down.
      const changes = people.map(([before, after]) => after - before);
      const sizes = ranks ? ranksOf(changes.map(Math.abs)) : changes.map(Math.abs);
      const signed = sizes.map((size, n) => Math.sign(changes[n]) * size);
      return repeated("gap", ranks, signed.length, mean(signed), () => {
        let sum = 0;
        for (const size of signed) sum += chance() < 0.5 ? size : -size;
        return sum / signed.length;
      });
    }
    const rows = ranks ? people.map(ranksOf) : people;
    const middle = mean(rows.flat());
    const measured = (list: number[][]) => {
      const sums = data.moments.map(() => 0);
      for (const row of list) row.forEach((one, at) => (sums[at] += one));
      return total(sums.map((sum) => (sum / list.length - middle) ** 2)) * list.length;
    };
    const mixed = rows.map((row) => [...row]);
    return repeated("spread", ranks, rows.flat().length, measured(rows), () => {
      for (const row of mixed) shuffle(row, chance);
      return measured(mixed);
    });
  }
  if (result.is === "link" && data.is === "numbers") {
    const ranks = result.test === "spearman";
    const centered = (list: number[]) => {
      const own = ranks ? ranksOf(list) : list;
      const middle = mean(own);
      const away = own.map((one) => one - middle);
      const size = Math.sqrt(total(away.map((one) => one * one)));
      return away.map((one) => one / size);
    };
    const x = centered(data.columns[0]);
    const y = centered(data.values);
    const measured = (list: number[]) => {
      let sum = 0;
      for (let n = 0; n < x.length; n++) sum += x[n] * list[n];
      return sum;
    };
    const mixed = [...y];
    return repeated("link", ranks, x.length, measured(y), () => {
      shuffle(mixed, chance);
      return measured(mixed);
    });
  }
  if (result.is === "counts" && data.is === "counts") {
    const { counts } = data;
    const names = counts.flatMap((row) =>
      row.flatMap((count, at) => Array.from({ length: count }, () => at)),
    );
    const sizes = counts.map(total);
    const { x, expected } = chiSquare(counts);
    const measured = () => {
      let from = 0;
      let sum = 0;
      sizes.forEach((size, group) => {
        const own = counts[0].map(() => 0);
        for (let n = 0; n < size; n++) own[names[from + n]]++;
        from += size;
        own.forEach((count, at) => {
          sum += (count - expected[group][at]) ** 2 / expected[group][at];
        });
      });
      return sum;
    };
    return repeated("parts", false, names.length, x, () => {
      shuffle(names, chance);
      return measured();
    });
  }
  return null;
}

export interface Pile {
  from: number;
  to: number;
  /** Shuffles that gave less than the table's own. */
  less: number;
  /** As much, or more. */
  as: number;
}

/** The shuffles in piles, for a picture with the table's own value in it. */
export function pilesOf({ found, own, of }: Shuffles, count = 26): Pile[] {
  const far = Math.max(Math.abs(own), ...most(found)) * 1.02 || 1;
  const both = of === "gap" || of === "link";
  const from = both ? -far : 0;
  const size = (far - from) / count;
  const piles = Array.from({ length: count }, (_, n) => ({
    from: from + n * size,
    to: from + (n + 1) * size,
    less: 0,
    as: 0,
  }));
  const least = Math.abs(own) * (1 - 1e-9);
  for (const one of found) {
    const at = Math.min(count - 1, Math.max(0, Math.floor((one - from) / size)));
    piles[at][Math.abs(one) >= least ? "as" : "less"]++;
  }
  return piles;
}
const most = (list: number[]): [number] => [
  list.reduce((top, one) => Math.max(top, Math.abs(one)), 0),
];
