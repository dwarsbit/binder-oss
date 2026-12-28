/**
 * Whether readers see Chart in the apps that use this package. The one setting for every build:
 * browser images, desktop apps and the public repositories. The apps' vite.config.ts read it.
 * While it is false, a build has none of Chart; a dev server and tests always have it.
 */
export const chartShown = false;

/**
 * Whether readers see the tests in Chart, and Check numbers in Cursive and Polemic. It works like
 * the setting above, and apart from it: Chart can come out first.
 */
export const testsShown = false;
