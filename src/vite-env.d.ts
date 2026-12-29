/// <reference types="vite/client" />

/** The app's version from package.json (vite.config.ts). */
declare const __APP_VERSION__: string;
/** Whether this build has Chart (packages/features). Its flag decides who sees it. */
declare const __CHART__: boolean;
/** The same for Molecule. */
declare const __MOLECULE__: boolean;
/** And for sources from other binders. */
declare const __LINKED_SOURCES__: boolean;
/** And for authors, and concepts by author. */
declare const __CONCEPT_AUTHORS__: boolean;
declare const __DEBATE__: boolean;

interface ImportMetaEnv {
  /** Sentry DSN for error reports; unset: none are sent (src/lib/monitoring.ts). */
  readonly VITE_SENTRY_DSN?: string;
  /** The tunnel reports go through; defaults to the Scholarkit API's. */
  readonly VITE_SENTRY_TUNNEL?: string;
  readonly VITE_SENTRY_ENVIRONMENT?: string;
}
