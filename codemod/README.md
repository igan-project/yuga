# yugajs-codemod

A codemod that moves a codebase from [Day.js](https://day.js.org) to yugajs. It rewrites the imports,
the plugin setup and the types, and leaves a `// TODO(yuga): ...` comment where yuga behaves
differently, for a human to review.

It is private for now (not published), and runs from a checkout of this repository.

## Usage

```sh
pnpm install
node codemod/src/cli.ts <paths...> [--module <path>] [--dry]
```

`<paths>` are files or folders (`.js .jsx .ts .tsx .mjs .cjs .mts .cts`, `node_modules` is skipped).
Commit first: files are rewritten in place. `--dry` writes nothing and shows what would change.

`--module <path>` (`-m`) chooses where the configured module is written, see below. Without it the
module is `yuga.ts` next to the first `dayjs.extend` call the codemod finds (the shallowest file, then
by name; a locale import or a method that needs an addon doesn't count), or, with no `extend` at
all, next to the shallowest file that uses Day.js, or `yuga.js` when that file is JavaScript. A module that exists with other content stops the run
before anything changes, choose another path.

### The configured module

Day.js's `dayjs.extend(...)` changes the one global `dayjs`. yugajs has no global state:
`base.with(addons)` makes a new factory, so the codemod makes one configured module and every file
imports it:

```ts
// src/yuga.ts, generated
import { yuga as base } from "yugajs";
import {
  bounds,
  diff,
  duration,
  format,
  get,
  inputs,
  isoString,
  lenientParse,
  relativeTime,
  rfc2822,
  setters,
  zoneNames,
} from "yugajs/addons";

export const yuga = base
  .with(
    diff,
    bounds,
    format,
    get,
    isoString,
    lenientParse,
    rfc2822,
    setters,
    zoneNames,
    duration,
    inputs
  )
  .with(relativeTime, { thresholds: [] });
export type Yuga = ReturnType<typeof yuga>;
```

- The `extend` calls of every file, in order, become the module: the addons once each (the three
  `arraySupport`, `bigIntSupport`, `objectSupport` plugins are one `inputs`), a plugin with a config
  gets its own `with`. The original `extend` calls are removed.
- Every `dayjs` import and `require` in every file is rewritten to import `yuga` from the module,
  with a path computed per file (`./yuga`, `../yuga`). A TypeScript module is imported without
  the extension, a `.js` one with it (Node.js ESM needs it), a `.mts` one as `.mjs` and a `.cts`
  one as `.cjs`. A `.js`, `.cjs` or `.mjs` file imports a `.ts` module as `./yuga.js`. Across
  Windows drives the path is absolute, with a TODO. The `Dayjs` type becomes the module's `Yuga`
  (`export type Yuga = ReturnType<typeof yuga>`, a `@typedef` in a `.js` module): core's own type
  has none of the addons' methods. The other types (`ConfigType`, `Duration`…) come from `yugajs`.
- An `extend` in a block (a condition, a function) is unconditional in the module, with a
  `TODO(yuga)` where it was.
- An unsupported, unofficial or custom plugin can't be moved, the module gets a `// TODO(yuga):`
  line for it and the file a TODO.
- Every project that uses Day.js gets a module, even with no `extend` (next to the first file that
  uses Day.js, or at `--module`). It always installs the addons that cover Day.js's core API, which
  is addons in yugajs: `diff`, `bounds` (`startOf`, `endOf`, `isBefore`...), `format` (it installs
  `locales`, so a locale switched by a tag needs nothing more), `get`, `isoString`, `lenientParse`
  (`2024/05/15` and the other loose forms), `rfc2822`, `setters` (`set`, `hour(5)`) and `zoneNames`
  (`toString`, `toUTCString`, `offsetName`). They are listed first, then the addons of the `extend`
  calls.
- A config is copied as written: if it uses a local variable, the module has to import it.

The codemod is a [jscodeshift](https://github.com/facebook/jscodeshift) transform (`src/transform.ts`,
the `tsx` parser), so it also runs with jscodeshift's own CLI:

```sh
npx jscodeshift -t codemod/src/transform.ts --parser=tsx --extensions=js,jsx,ts,tsx src
```

It prints every file with its TODOs (`file line N: message`) and a summary by kind. It doesn't touch
your `package.json`: remove `dayjs` and add `yugajs` yourself.

## What it rewrites

| Day.js                                                                                                     | yugajs                                                                             |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `import dayjs from "dayjs"` (any local name, `dayjs/esm`, `import * as`), `const dayjs = require("dayjs")` | `import { yuga } from "./yuga"` (the configured module), references renamed `yuga` |
| a name conflict (`yuga` is already a binding)                                                              | `import { yuga as dayjs } from "./yuga"`, references stay                          |
| `dayjs.isDayjs(x)`                                                                                         | `yuga.isYuga(x)`                                                                   |
| `Dayjs`, `dayjs.Dayjs`                                                                                     | `Yuga` (`import type` from `yugajs`)                                               |
| `ConfigType`, `OpUnitType`, `UnitType`, `QUnitType`, `ManipulateType`, `Duration`, `Locale`                | `yuga.Parsable`, `yuga.Unit`, `yuga.Duration`, `yuga.Locale`                       |
| `import "dayjs/locale/fr"` (and `require`)                                                                 | removed, yuga builds every `Intl` locale, `.locale("fr")` stays                    |
| `import utc from "dayjs/plugin/utc"` and `dayjs.extend(utc)`                                               | removed for the plugins in yuga's core                                             |
| `dayjs.extend(customParseFormat)` (consecutive or not, in any file)                                        | removed, `base.with(customParseFormat)` in the module, from `yugajs/addons`        |

`import dayjs from "dayjs/esm"` and the `dayjs/esm/plugin/*` paths are read like the CommonJS ones,
and so are paths with `.js`.

### Plugins

Built from `src/mapping.ts`, which covers every official Day.js plugin:

- Core (nothing to install): `utc`, `timezone`, `isSameOrBefore`, `isSameOrAfter`, `quarterOfYear`,
  `weekOfYear`, `negativeYear`.
- Addons (`base.with`, imported from `yugajs/addons`): `inputs` (`arraySupport`, `bigIntSupport`, `objectSupport`),
  `advancedFormat`, `buddhistEra`, `localizedFormat`, `calendar`, `customParseFormat`, `dayOfYear`,
  `isBetween`, `isLeapYear`, `isToday` (with `isTomorrow` and `isYesterday`), `preParsePostFormat`,
  `relativeTime`, `toArray`, `toObject`, `weeks` (`weekday`, `weekYear`, `isoWeek`,
  `isoWeeksInYear`), `duration`, `minMax`, `localeData` (with `updateLocale`).
- Unsupported, left as they are with a TODO: `badMutable`, `devHelper`, `isMoment`, `pluralGetSet`
  (use the singular methods: `minutes()` is `minute()`).

Plugins that map to the same addon are installed once, with the first config: a later config that
differs is dropped, with a `// TODO(yuga):` line in the module and a line in the run's summary. A
plugin that isn't an official one (your own, or from npm) can't be moved to the module: Day.js
plugins reach into `$d` and `$utils`, which yuga doesn't have, so they have to be ported to an addon
(`defineAddon`) and added to `with` by hand. The module has a TODO for each.

## What it flags

Each comment links to the [parity page](https://yuga.igan.dev/about/dayjs-parity/), the differences
a static pattern can find:

- `add(dayjs.duration(...))` and `subtract`: weeks and parts are added differently.
- `toString()`: the local string, Day.js's is `toUTCString()`.
- `toISOString(true)`: keeps the offset.
- `format("...q...")`: lowercase `q` is the quarter.
- `dayjs(input, "format")`: the literal text of a format has to match.
- `tz.setDefault(zone)`, `isToday()` and its siblings on a `tz`/`utc` instance, `offsetName()`
  (throws on invalid).
- `dayjs.duration("-P1D")` (negative), `duration.format()`, `weeks()` / `isoWeeks()`,
  `localeData().longDateFormat(...)`, `updateLocale(...)`.
- `dayjs(10n)`: a BigInt needs the `inputs` addon, and is invalid without it.
- Day.js internals: `.$d`, `.$L`, `.$u`, `.$utils`...
- `extend` in a block or after a braceless `if` (now unconditional); `extend` of an unsupported,
  unofficial or custom plugin; a config passed to `extend` (`relativeTime`'s options); an `extend`
  in an expression, which stays (yuga has no `extend`); a locale object import
  (`import fr from "dayjs/locale/fr"`); a plugin binding used outside `extend`; a type with no yuga
  equivalent (`PluginFunc`, `OptionType`).
- `require("dayjs")`: yugajs is ESM only, `require("yugajs")` needs Node.js 22.12 or later.

A comment is added once: running the codemod again changes nothing.

## Limitations

- Static patterns only. A call is flagged when its chain starts at the factory (`dayjs(...).add(...)`);
  a method on a variable of type `Dayjs` isn't followed, so `d.toString()` isn't flagged.
- `import dayjs = require("dayjs")` is flagged, not rewritten. `import dayjs from "dayjs"` inside a
  `declare module` or a re-export (`export { default } from "dayjs"`) isn't handled.
- Code that passes `dayjs` itself around (`const d = dayjs; d.extend(...)`) isn't followed.
- An `extend` that is a statement of a file, a block, a `case`, a namespace or a static block is
  removed. As the body of a braceless `if`, loop or label it is replaced by `{}`. Inside an
  expression (`x && dayjs.extend(p)`, an arrow function body, `export default dayjs.extend(p)`) it
  can't be removed, its value is used: it stays as `yuga.extend(p)`, which doesn't exist, with a
  TODO.
- The module is ESM, even in a CommonJS project (yugajs is ESM only); a `require` file gets
  `require("./yuga.js")`, which needs Node.js 22.12 or later, or `.mjs` and `import`.
- Files are read twice (once for the `extend` calls, once to rewrite), the module is written before
  the rewrite: a module path that is a directory, or that can't be written, stops the run with
  nothing changed.
- The output keeps your formatting where it can, but new import lines are in recast's style: run your
  formatter after it.
- Locale names that aren't a BCP 47 tag (Day.js's `x-pseudo`) have no yuga locale.

## Tests

`pnpm test` at the root runs them (the `codemod` project), or `pnpm vitest run --project=codemod`.
The end to end test (`test/e2e.test.ts`) runs a snippet against Day.js and its output against the
built bundle, so `pnpm build` first.
