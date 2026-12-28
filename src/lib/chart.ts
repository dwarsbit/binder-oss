import { lazy } from "react";
import { isShown } from "@scholarkit/features";
import { useChart, type ChartHost } from "@scholarkit/chart-editor/host";

type Chart = ReturnType<typeof useChart>;

/** Whether lists show as charts and notes hold them. */
export const hasChart = __CHART__ && isShown("chart");

/** Charts in notes. Null while Chart is hidden. */
export const useChartHere: (host: ChartHost) => Chart | null =
  __CHART__ && hasChart ? useChart : () => null;

/** A list as a chart, which loads with the engine once someone looks at one. */
export const ListChart =
  __CHART__ && hasChart ? lazy(() => import("@/components/ListChart")) : () => null;
