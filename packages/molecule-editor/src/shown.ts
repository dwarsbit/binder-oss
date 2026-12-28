/**
 * Whether readers see Molecule in the apps that use this package. The one setting for every build:
 * browser images, desktop apps and the public repositories. The apps' vite.config.ts read it.
 * While it is false, a build has none of Molecule; a dev server and tests always have it.
 */
export const moleculeShown = false;
