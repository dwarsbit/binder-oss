/** A bit of ink beside a page's text, in pixels. */
export interface Ink {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** The column it is beside: 1 for the second page of a scan of two at once. */
  column: 0 | 1;
}

/** A picture's pixels, as a canvas gives them. */
interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Runs of `true`, joined over gaps of up to `gap`. */
function bands(on: ArrayLike<number | boolean>, gap: number): Array<[number, number]> {
  const found: Array<[number, number]> = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i]) continue;
    const last = found[found.length - 1];
    if (last && i - last[1] <= gap) last[1] = i;
    else found.push([i, i]);
  }
  return found;
}

/** Where a page is dark, a little blurred so that specks and thin strokes even out. */
function inkOf({ data, width, height }: Pixels): Uint8Array {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++)
    gray[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  // Twice a box of three: close to a Gaussian, and quick.
  const pass = (from: Float32Array, step: number) => {
    const to = new Float32Array(from.length);
    for (let i = 0; i < from.length; i++)
      to[i] = ((from[i - step] ?? from[i]) + from[i] + (from[i + step] ?? from[i])) / 3;
    return to;
  };
  let soft: Float32Array = gray;
  for (let i = 0; i < 2; i++) soft = pass(pass(soft, 1), width);
  // Paper is what most of the page is: ink is clearly darker, also on a yellow page.
  const count = new Uint32Array(256);
  for (let i = 0; i < soft.length; i += 7) count[Math.round(soft[i])]++;
  let paper = 255;
  for (let i = 80, best = 0; i < 256; i++)
    if (count[i] > best) best = count[(paper = i)];
  const dark = Math.min(paper * 0.75, 180);
  const ink = new Uint8Array(soft.length);
  for (let i = 0; i < soft.length; i++) ink[i] = soft[i] < dark ? 1 : 0;
  return ink;
}

/** The left and right edge of the text between `from` and `to`; null on an empty page. */
function textEdges(
  ink: Uint8Array,
  width: number,
  height: number,
  from: number,
  to: number,
): [number, number] | null {
  const top = Math.round(height * 0.12);
  const bottom = Math.round(height * 0.9);
  const share = new Float32Array(to - from);
  for (let y = top; y < bottom; y++)
    for (let x = from; x < to; x++) share[x - from] += ink[y * width + x];
  const smooth = share.map((_, i) => {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += share[i + k] ?? 0;
    return sum / 9;
  });
  // The dark edge of a scan is not text: it is dark all the way down.
  const text = smooth.slice();
  share.forEach((n, i) => {
    if (n > (bottom - top) * 0.6) text.fill(0, Math.max(0, i - 8), i + 9);
  });
  const most = Math.max(...text);
  if (most < (bottom - top) * 0.03) return null;
  let left = 0;
  let right = text.length - 1;
  while (left < right && text[left] <= most * 0.4) left++;
  while (right > left && text[right] <= most * 0.4) right--;
  return [from + left, from + right];
}

/**
 * The bits of ink beside the text of a page drawn at 200 dots per inch, each the size of a
 * number or a letter.
 */
export function inkBeside(pixels: Pixels): Ink[] {
  const { width, height } = pixels;
  const ink = inkOf(pixels);
  const unit = height / 2200;
  // A picture wider than high is two pages at once.
  const halves: Array<[number, number, 0 | 1]> =
    width > height * 1.15
      ? [
          [0, width >> 1, 0],
          [width >> 1, width, 1],
        ]
      : [[0, width, 0]];
  const found: Ink[] = [];
  for (const [start, end, column] of halves) {
    const edges = textEdges(ink, width, height, start, end);
    if (!edges) continue;
    const sides: Array<[number, number]> = [
      [start + 8, edges[0] - 6],
      [edges[1] + 8, end - 8],
    ];
    const top = Math.round(height * 0.07);
    const bottom = Math.round(height * 0.95);
    const side: Ink[] = [];
    for (const [from, to] of sides) {
      // Inside the dark edge of the paper or the shadow of the spine.
      const dark = (x: number) => {
        let rows = 0;
        for (let y = top; y < bottom; y += 4) rows += ink[y * width + x];
        return rows * 4 > (bottom - top) * 0.4;
      };
      let [x0, x1] = [from, to];
      for (let x = from; x < to; x++)
        if (dark(x)) {
          if (x < edges[0]) x0 = x + 6;
          else x1 = Math.min(x1, x - 6);
        }
      if (x1 - x0 < 30) continue;
      const rows = new Uint8Array(bottom - top);
      for (let y = top; y < bottom; y++)
        for (let x = x0; x < x1 && !rows[y - top]; x++)
          if (ink[y * width + x]) rows[y - top] = 1;
      for (const [a, b] of bands(rows, 3)) {
        if (b - a < 6 || b - a > 40 * Math.max(1, unit)) continue;
        const columns = new Uint8Array(x1 - x0);
        for (let y = top + a; y <= top + b; y++)
          for (let x = x0; x < x1; x++) if (ink[y * width + x]) columns[x - x0] = 1;
        for (const [c, d] of bands(columns, 22)) {
          if (d - c < 5 || d - c > 200) continue;
          side.push({
            left: x0 + c,
            top: top + a,
            right: x0 + d + 1,
            bottom: top + b + 1,
            column,
          });
        }
      }
    }
    // A page full of specks has no numbers worth reading.
    if (side.length <= 40) found.push(...side.sort((a, b) => a.bottom - b.bottom));
  }
  return found;
}
