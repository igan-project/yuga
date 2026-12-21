// NOTE: `pnpm mutation:static`, an occasional full check: `stryker.config.json` with its static
// mutants too (see its `ignoreStatic_comment`). The CLI's `--ignoreStatic` only turns them off.
import config from "./stryker.config.json" with { type: "json" };

export default { ...config, ignoreStatic: false };
