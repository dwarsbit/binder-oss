import { isShown } from "@scholarkit/features";

declare const __CHART_TESTS__: boolean;

/** Whether to show the tests. An app whose vite.config.ts doesn't have them in its build has none. */
export const hasTests: boolean =
  typeof __CHART_TESTS__ !== "undefined" && __CHART_TESTS__ && isShown("chart-tests");
