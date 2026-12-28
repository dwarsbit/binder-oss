// Pictures on the buttons for what a chemist draws. Each shows what you get; Lucide has none of
// these. All other buttons use Lucide.

import type { ReactNode } from "react";

const corners = [0, 1, 2, 3, 4, 5]
  .map((n) => {
    const angle = (Math.PI / 3) * n - Math.PI / 2;
    return `${(10 + 7.2 * Math.cos(angle)).toFixed(2)} ${(10 + 7.2 * Math.sin(angle)).toFixed(2)}`;
  })
  .join("L");
const HEXAGON = `M${corners}Z`;

const picture = (inside: ReactNode) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {inside}
  </svg>
);

export const BondIcon = {
  one: picture(<path d="M4 15.5L16 4.5" />),
  two: picture(<path d="M3 13.5L14 3.4M6 16.6L17 6.5" />),
  three: picture(<path d="M2.4 12L12.4 2.8M5 14.8L15 5.6M7.6 17.6L17.6 8.4" />),
  up: picture(<path d="M3.5 16L14 3.6L17 6.6Z" fill="currentColor" />),
  down: picture(
    <path d="M4.8 14.2l1.2 1.2M6.6 11.6l2 2M8.5 9l2.8 2.8M10.4 6.4l3.6 3.6M12.3 3.8l4.4 4.4" />,
  ),
  chain: picture(<path d="M2 13l5.3-5.5 5.3 5.5L18 7.5" />),
  benzene: picture(
    <>
      <path d={HEXAGON} />
      <path d="M13.6 8.1v3.8M6.6 11.9l3.3 2M6.6 8.1l3.3-2" />
    </>,
  ),
  ring: picture(<path d={HEXAGON} />),
  pairs: picture(
    <>
      <g fill="currentColor" stroke="none">
        <circle cx="6.8" cy="4" r="1.7" />
        <circle cx="13.2" cy="4" r="1.7" />
      </g>
      <circle cx="10" cy="12.6" r="4.2" />
    </>,
  ),
  curve: picture(
    <>
      <path d="M3.5 15.5C3.5 6 14.5 3 16 12" />
      <path d="M12.8 10.4L16.1 13l1.8-3.7" />
    </>,
  ),
};
