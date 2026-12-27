// The round numbers along the sides of a plot.

export interface Tick {
  at: number;
  label: string;
}

/** 1, 2, 2.5 or 5 times a power of ten: the round number at or above a size. */
export function roundUp(size: number): number {
  if (!(size > 0) || !Number.isFinite(size)) return 1;
  const power = 10 ** Math.floor(Math.log10(size));
  return [1, 2, 2.5, 5, 10]
    .map((one) => one * power)
    .find((one) => one >= size * (1 - 1e-9))!;
}

/** Round numbers around a stretch, about as many as fit. */
export function around(from: number, to: number, count: number): [number, number] {
  const step = roundUp((to - from) / count);
  return [Math.floor(from / step + 1e-9) * step, Math.ceil(to / step - 1e-9) * step];
}

export function ticksOf(from: number, to: number, count: number): Tick[] {
  const step = roundUp((to - from) / count);
  const digits = Math.max(
    0,
    -Math.floor(Math.log10(step) + 1e-9) +
      (/^25/.test(String(step).replace(/[0.]/g, "")) ? 1 : 0),
  );
  const found: Tick[] = [];
  for (let n = Math.ceil(from / step - 1e-9); n * step <= to + step * 1e-9; n++) {
    const at = n * step;
    found.push({ at, label: labelOf(at, digits) });
  }
  return found;
}

function labelOf(value: number, digits: number): string {
  if (value === 0) return "0";
  if (Math.abs(value) >= 1e6 || Math.abs(value) < 1e-4) {
    const [base, power] = value.toExponential(2).split("e");
    return `${Number(base)}e${Number(power)}`.replaceAll("-", "−");
  }
  return Number(value.toFixed(Math.min(10, digits)))
    .toString()
    .replace("-", "−");
}

/** −2π, −π, 0, π, 2π; halves when there is room for them. */
export function turnTicks(from: number, to: number, count: number): Tick[] {
  const size = (to - from) / Math.PI;
  const step =
    [0.25, 0.5, 1, 2, 5, 10, 20, 50].find((one) => size / one <= count) ?? 100;
  const found: Tick[] = [];
  for (
    let n = Math.ceil(from / Math.PI / step - 1e-9);
    n * step <= to / Math.PI + 1e-9;
    n++
  ) {
    const quarters = Math.round(n * step * 4);
    const by = quarters % 4 === 0 ? 1 : quarters % 2 === 0 ? 2 : 4;
    const above = Math.abs((quarters * by) / 4);
    const text =
      above === 0 ? "0" : `${above === 1 ? "" : above}π${by === 1 ? "" : `/${by}`}`;
    found.push({ at: n * step * Math.PI, label: quarters < 0 ? `−${text}` : text });
  }
  return found;
}

/** A value beside a point: 14.2, not 14.176942. */
export function short(value: number, span: number): string {
  const digits = Math.min(8, Math.max(0, 2 - Math.floor(Math.log10(span || 1))));
  const text = Number(value.toFixed(digits)).toString();
  return text.replace("-", "−");
}
