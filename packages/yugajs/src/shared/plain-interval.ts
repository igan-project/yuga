// cspell:ignore rspack
// NOTE: Intervals of plain dates are code of the `interval` addon that only runs when a factory has
// the `plain` addon too (`core.with(interval, plain)`, no third import). This module is what makes
// an app without `plain` not pay for them: `interval`'s module sets the variable and never reads it,
// only `plain`'s reads it. A bundler that drops unused code (rolldown, rollup, Vite, webpack, Rspack;
// not esbuild) then sees a variable nobody reads, and drops it with all the code it holds.
// Keep it so: no other reader, and no reference to that code from what `interval` runs.
let install: ((factory: object) => void) | undefined;

export const setPlainInterval = (of: (factory: object) => void): void => {
  install = of;
};

export const getPlainInterval = (): ((factory: object) => void) | undefined => install;
