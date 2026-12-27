import { describe, expect, it } from "vitest";
import {
  fitExponential,
  fitModel,
  fitPolynomial,
  fitPower,
  missOf,
  type Model,
} from "./fit.js";
import type { Point } from "./picture.js";

const at = (xs: number[], f: (x: number) => number): Point[] =>
  xs.map((x) => ({ x, y: f(x) }));
const upTo = (count: number, step = 1) =>
  Array.from({ length: count }, (_, n) => n * step);
/** Always the same noise. */
const noisy = (points: Point[], size: number) =>
  points.map(({ x, y }, n) => ({ x, y: y + size * Math.sin(12.9898 * (n + 1)) }));
const coffee = [
  [0, 88],
  [2, 77.6],
  [4, 67.7],
  [6, 58.9],
  [8, 52.7],
  [10, 48.3],
  [15, 36.9],
  [20, 32],
  [30, 24.9],
].map(([x, y]) => ({ x, y }));

describe("a polynomial", () => {
  it("goes through points that lie on one", () => {
    const line = fitPolynomial(
      at([1, 2, 5], (x) => 3 * x - 2),
      1,
    )!;
    expect(line.values[0]).toBeCloseTo(-2, 10);
    expect(line.values[1]).toBeCloseTo(3, 10);
    expect(line.r2).toBeCloseTo(1, 12);
    const parabola = fitPolynomial(
      at([-3, 0, 1, 4], (x) => 2 * x * x - x + 7),
      2,
    )!;
    parabola.values.forEach((one, n) => expect(one).toBeCloseTo([7, -1, 2][n], 9));
  });

  it("is what a book gives for points that don't", () => {
    // Anscombe's first set: y = 3.00 + 0.500x, R² = 0.67.
    const x = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
    const y = [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68];
    const { values, r2 } = fitPolynomial(
      x.map((one, n) => ({ x: one, y: y[n] })),
      1,
    )!;
    expect(values[0]).toBeCloseTo(3.0001, 4);
    expect(values[1]).toBeCloseTo(0.5001, 4);
    expect(r2).toBeCloseTo(0.6665, 4);
  });

  it("keeps its digits for years", () => {
    const { values } = fitPolynomial(
      at([1990, 2000, 2010, 2020], (x) => 0.5 * (x - 2000) ** 2 + 3),
      2,
    )!;
    expect(values[2]).toBeCloseTo(0.5, 9);
    expect(values[1]).toBeCloseTo(-2000, 4);
  });

  it("needs enough places", () => {
    expect(
      fitPolynomial(
        at([1], (x) => x),
        1,
      ),
    ).toBeNull();
    expect(
      fitPolynomial(
        [
          { x: 1, y: 1 },
          { x: 1, y: 2 },
        ],
        1,
      ),
    ).toBeNull();
    // All at one height: nothing to explain.
    expect(
      fitPolynomial(
        at([1, 2, 3], () => 4),
        1,
      )!.r2,
    ).toBeNull();
  });
});

describe("growth", () => {
  it("is found for any size and direction", () => {
    for (const [a, b] of [
      [3, 0.2],
      [500, -3],
      [-2, 0.01],
      [1e-4, 1.5],
    ]) {
      const { values } = fitExponential(at(upTo(9), (x) => a * Math.exp(b * x)))!;
      expect(values[0] / a).toBeCloseTo(1, 5);
      expect(values[1] / b).toBeCloseTo(1, 5);
    }
  });

  it("is found for a power, from 0 on", () => {
    for (const [a, b] of [
      [4.9, 2],
      [2, 0.5],
      [100, -1.5],
    ]) {
      const xs = b > 0 ? [0, 1, 2, 4, 9] : [0.5, 1, 2, 4, 9];
      const { values } = fitPower(at(xs, (x) => a * x ** b))!;
      expect(values[0]).toBeCloseTo(a, 5);
      expect(values[1]).toBeCloseTo(b, 6);
    }
    expect(fitPower(at([-1, 1, 2], (x) => x))).toBeNull();
  });
});

describe("a formula of your own", () => {
  const model = (points: Point[], own: Model, count: number, given?: number[]) =>
    fitModel(own, points, count, given)!;

  it("cools down coffee", () => {
    const own: Model = (x, [a, k, c]) => a * Math.exp(-k * x) + c;
    const { values, r2 } = model(coffee, own, 3);
    expect(values[0]).toBeCloseTo(67.5419, 3);
    expect(values[1]).toBeCloseTo(0.092671, 5);
    expect(values[2]).toBeCloseTo(20.8304, 3);
    expect(r2).toBeCloseTo(0.99927, 5);
  });

  it("finds waves, bells and S-curves by itself", () => {
    const cases: Array<[Model, number[], number[]]> = [
      [
        (x, [a, w, p, c]) => a * Math.sin(w * x + p) + c,
        [3, 1.7, 0.6, 10],
        upTo(40, 0.3),
      ],
      [
        (x, [a, m, s]) => a * Math.exp(-((x - m) ** 2) / (2 * s * s)),
        [5, 120, 8],
        upTo(40, 2).map((x) => x + 80),
      ],
      [(x, [l, k, m]) => l / (1 + Math.exp(-k * (x - m))), [900, 0.4, 14], upTo(30)],
      [(x, [v, k]) => (v * x) / (k + x), [12, 3.5], [0.5, 1, 2, 4, 8, 16, 32]],
    ];
    for (const [own, wanted, xs] of cases) {
      const exact = at(xs, (x) => own(x, wanted));
      const { values, r2 } = model(noisy(exact, 0.01 * wanted[0]), own, wanted.length);
      expect(r2).toBeGreaterThan(0.995);
      // Another way to write the same wave counts too.
      expect(missOf(own, exact, values) / exact.length).toBeLessThan(
        (0.02 * wanted[0]) ** 2,
      );
    }
  });

  it("takes the slowest wave through the points", () => {
    const own: Model = (x, [a, w, p, c]) => a * Math.sin(w * x + p) + c;
    // At whole numbers, 2π − 1.9 gives the same points as 1.9.
    const points = at(upTo(12), (x) => Number(own(x, [2, 1.9, 0.4, 1]).toFixed(2)));
    expect(Math.abs(model(points, own, 4).values[1])).toBeCloseTo(1.9, 2);
  });

  it("finds a place beyond the points", () => {
    const own: Model = (x, [a, b]) => a * Math.log(b - x);
    const { values } = model(
      at([0, 2, 4, 6, 8, 10, 15, 20, 30], (x) => own(x, [25, 34])),
      own,
      2,
    );
    expect(values[1]).toBeCloseTo(34, 5);
  });

  it("starts where someone says", () => {
    const own: Model = (x, [w]) => Math.sin(w * x);
    const points = at(upTo(50, 0.1), (x) => Math.sin(9 * x));
    expect(model(points, own, 1, [8.8]).values[0]).toBeCloseTo(9, 6);
  });

  it("gives up on what has no value there", () => {
    expect(
      fitModel(
        (x, [a]) => a * Math.log(-x),
        at([1, 2, 3], (x) => x),
        1,
      ),
    ).toBeNull();
    expect(
      fitModel(
        (x) => x,
        at([1, 2], (x) => x),
        0,
      )!.r2,
    ).toBe(1);
  });

  it("is quick enough to type along with", () => {
    const own: Model = (x, [a, w, p, c]) => a * Math.sin(w * x + p) + c;
    const points = noisy(
      at(upTo(200, 0.05), (x) => own(x, [3, 1.7, 0.6, 10])),
      0.1,
    );
    const start = performance.now();
    model(points, own, 4);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
