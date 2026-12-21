// NOTE: Browser project setup (see `vitest.config.ts`), what an app needs where `Temporal` isn't
// native: the polyfill is loaded once, before yuga. It only defines `Temporal` when it is missing.
import "temporal-polyfill/global";
