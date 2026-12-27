// The colors of a chart, on paper and on a dark screen.

import type { Palette } from "./model.js";

/** Every pair is told apart with red-green color blindness too: 9.4 or more apart in OKLab with
    the simulation of Machado, where 8 is enough. Changing one breaks that easily. */
const COLORS = {
  light: ["#0072B2", "#D98200", "#0F9F78", "#881876", "#8D4905", "#9F72FA"],
  dark: ["#3B97D8", "#D98A12", "#1CA67E", "#BB297A", "#965807", "#7C4CD0"],
};
const ENDS = {
  grays: { light: ["#2B2B2B", "#C4C4C4"], dark: ["#F0F0F0", "#5C5C5C"] },
  tints: { light: ["#00406B", "#A9D2EE"], dark: ["#C4E2F6", "#1D5F92"] },
};

const parts = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** As many colors as there are groups, the same ones each time. */
export function colorsOf(palette: Palette, count: number, dark = false): string[] {
  const mode = dark ? "dark" : "light";
  if (palette === "colors") return COLORS[mode];
  const [from, to] = ENDS[palette][mode].map(parts);
  // One group gets a middle tone, as black bars are heavy on a page.
  const steps =
    count < 2 ? [0.35] : Array.from({ length: count }, (_, n) => n / (count - 1));
  return steps.map(
    (step) =>
      `#${from
        .map((part, n) =>
          Math.round(part + step * (to[n] - part))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")}`,
  );
}

/** White or black letters, whichever reads better on a color. */
export function lettersOn(hex: string): string {
  const [r, g, b] = parts(hex).map((part) => {
    const one = part / 255;
    return one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#1a1a1a" : "#ffffff";
}
