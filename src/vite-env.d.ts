/// <reference types="vite/client" />

/** The app's version from package.json (vite.config.ts). */
declare const __APP_VERSION__: string;
/** Whether Chart is on: always while developing, else as packages/chart-editor/src/shown.ts says. */
declare const __CHART__: boolean;
/** Whether Molecule is on: always while developing, else as packages/molecule-editor/src/shown.ts says. */
declare const __MOLECULE__: boolean;

interface ImportMetaEnv {
  /** Sentry DSN for error reports; unset: none are sent (src/lib/monitoring.ts). */
  readonly VITE_SENTRY_DSN?: string;
  /** The tunnel reports go through; defaults to the Scholarkit API's. */
  readonly VITE_SENTRY_TUNNEL?: string;
  readonly VITE_SENTRY_ENVIRONMENT?: string;
}
