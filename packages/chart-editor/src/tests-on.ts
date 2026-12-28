declare const __CHART_TESTS__: boolean;

/** Whether this build has the tests: see shown.ts. An app that doesn't say has none. */
export const hasTests: boolean =
  typeof __CHART_TESTS__ !== "undefined" && __CHART_TESTS__;
