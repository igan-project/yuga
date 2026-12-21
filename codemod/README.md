# yugajs-codemod

A codemod that moves a codebase from [Day.js](https://day.js.org) to yugajs. It rewrites the imports,
the plugin setup and the types, and leaves a `// TODO(yuga): ...` comment where yuga behaves
differently, for a human to review.

It is private for now (not published), and runs from a checkout of this repository.

## Usage

```sh
pnpm install
node codemod/src/cli.ts <paths...> [--dry]
```

`<paths>` are files or folders (`.js .jsx .ts .tsx .mjs .cjs .mts .cts`, `node_modules` is skipped).
Commit first: files are rewritten in place. `--dry` writes nothing and shows what would change.

The codemod is a [jscodeshift](https://github.com/facebook/jscodeshift) transform (`src/transform.ts`,
the `tsx` parser), so it also runs with jscodeshift's own CLI:

```sh
npx jscodeshift -t codemod/src/transform.ts --parser=tsx --extensions=js,jsx,ts,tsx src
```

It prints every file with its TODOs (`file line N: message`) and a summary by kind. It doesn't touch
your `package.json`: remove `dayjs` and add `yugajs` yourself.

## What it rewrites

| Day.js                                                                                                     | yugajs                                                                                                |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `import dayjs from "dayjs"` (any local name, `dayjs/esm`, `import * as`), `const dayjs = require("dayjs")` | `import { yuga } from "yugajs"`, every reference renamed to `yuga`                                    |
| a name conflict (`yuga` is already a binding)                                                              | `import { yuga as dayjs } from "yugajs"`, references stay                                             |
| `dayjs.isDayjs(x)`                                                                                         | `yuga.isYuga(x)`                                                                                      |
| `Dayjs`, `dayjs.Dayjs`                                                                                     | `Yuga` (`import type`)                                                                                |
| `ConfigType`, `OpUnitType`, `UnitType`, `QUnitType`, `ManipulateType`, `Duration`, `Locale`                | `yuga.Parsable`, `yuga.Unit`, `yuga.Duration`, `yuga.Locale`                                          |
| `import "dayjs/locale/fr"` (and `require`)                                                                 | removed, yuga builds every `Intl` locale, `.locale("fr")` stays                                       |
| `import utc from "dayjs/plugin/utc"` and `dayjs.extend(utc)`                                               | removed for the plugins in yuga's core                                                                |
| `dayjs.extend(customParseFormat)`                                                                          | `export const yuga = base.with(customParseFormat)`, imported from `yugajs/addons/custom-parse-format` |
| `dayjs.extend(duration)`                                                                                   | `base.with(duration)`, imported from `yugajs/addons/duration`                                         |
| consecutive `dayjs.extend(...)` statements                                                                 | one `base.with(minMax, customParseFormat)` in the same order                                          |

`import dayjs from "dayjs/esm"` and the `dayjs/esm/plugin/*` paths are read like the CommonJS ones,
and so are paths with `.js`.

### Plugins

Built from `src/mapping.ts`, which covers every official Day.js plugin:

- Core (nothing to install): `utc`, `timezone`, `isSameOrBefore`, `isSameOrAfter`, `quarterOfYear`,
  `weekOfYear`, `negativeYear`.
- Addons (`yuga.with`): `inputs` (`arraySupport`, `bigIntSupport`, `objectSupport`),
  `advancedFormat`, `buddhistEra`, `localizedFormat`, `calendar`, `customParseFormat`, `dayOfYear`,
  `isBetween`, `isLeapYear`, `isToday` (with `isTomorrow` and `isYesterday`), `preParsePostFormat`,
  `relativeTime`, `toArray`, `toObject`, `weeks` (`weekday`, `weekYear`, `isoWeek`,
  `isoWeeksInYear`), `duration`, `minMax`, `localeData` (with `updateLocale`).
- Unsupported, left as they are with a TODO: `badMutable`, `devHelper`, `isMoment`, `pluralGetSet`
  (use the singular methods: `minutes()` is `minute()`).

Plugins that map to the same yuga module are installed once. A plugin that isn't an official one
(your own, or from npm) is passed to `with` as it is, with a TODO: Day.js plugins reach into `$d`
and `$utils`, which yuga doesn't have, so they have to be ported to an addon (`defineAddon`). The
addons of a block are one factory, `export const yuga = base.with(...)`: `yuga` imported from
`yugajs` is renamed `base`, and the other files of your project import the factory from this one.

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
- `dayjs(10n)`: a BigInt needs `yugajs/addons/big-int-support`, and is invalid without it.
- Day.js internals: `.$d`, `.$L`, `.$u`, `.$utils`...
- `extend` of an unsupported, unofficial or custom plugin; a config passed to `extend`
  (`relativeTime`'s options); a locale object import (`import fr from "dayjs/locale/fr"`); a plugin
  binding used outside `extend`; a type with no yuga equivalent (`PluginFunc`, `OptionType`).
- `require("dayjs")`: yugajs is ESM only, `require("yugajs")` needs Node.js 22.12 or later.

A comment is added once: running the codemod again changes nothing.

## Limitations

- Static patterns only. A call is flagged when its chain starts at the factory (`dayjs(...).add(...)`);
  a method on a variable of type `Dayjs` isn't followed, so `d.toString()` isn't flagged.
- `import dayjs = require("dayjs")` is flagged, not rewritten. `import dayjs from "dayjs"` inside a
  `declare module` or a re-export (`export { default } from "dayjs"`) isn't handled.
- Code that passes `dayjs` itself around (`const d = dayjs; d.extend(...)`) isn't followed.
- The output keeps your formatting where it can, but new import lines are in recast's style: run your
  formatter after it.
- Locale names that aren't a BCP 47 tag (Day.js's `x-pseudo`) have no yuga locale.

## Tests

`pnpm test` at the root runs them (the `codemod` project), or `pnpm vitest run --project=codemod`.
The end to end test (`test/e2e.test.ts`) runs a snippet against Day.js and its output against the
built bundle, so `pnpm build` first.
