<a href="https://yuga.igan.dev"><img src="https://raw.githubusercontent.com/igan-project/atmospherics/main/brand/banners/yuga.png" alt="yuga: a modern date and time API on Temporal" width="100%"></a>

<p align="center">
  <a href="https://yuga.igan.dev"><b>DOCS</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://vitest.igan.dev/yuga/"><b>METRICS</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://www.npmjs.com/package/yugajs"><b>NPM</b></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/yugajs"><img src="https://img.shields.io/npm/v/yugajs" alt="npm version"></a>
  <a href="https://app.circleci.com/pipelines/github/igan-project/yuga"><img src="https://img.shields.io/circleci/build/github/igan-project/yuga/main" alt="CI"></a>
  <a href="https://app.codecov.io/gh/igan-project/yuga"><img src="https://img.shields.io/codecov/c/github/igan-project/yuga" alt="coverage"></a>
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/yugajs" alt="MIT license"></a>
</p>

yuga is a modern date and time API on the native [`Temporal`](https://tc39.es/proposal-temporal/) API, drawing on [Day.js](https://day.js.org), [Luxon](https://moment.github.io/luxon/), [date-fns](https://date-fns.org) and [rrule](https://github.com/jkbrzt/rrule), with time zones built in and every `Intl` locale through the `locales` addon. Its calls are Day.js-compatible, so most Day.js code moves over with few changes (the [differences](https://yuga.igan.dev/about/dayjs-parity/) are documented), and the [codemod](packages/codemod/README.md) writes the factory with the addons for Day.js's API. Core keeps only the engine, every other part is an addon you install. Immutable, ESM only.

```sh
pnpm add yugajs
```

```ts
import { yuga as base } from "yugajs";
import { format } from "yugajs/addons";
import fr from "yugajs/locale/fr"; // the French packs, imported by the app

// Core is the engine (zones, ISO parsing, add, getters). `format`, `startOf`, `diff` and the rest
// of Day.js's API are addons: `base.with(...)` makes a factory with the ones you use.
const yuga = base.with(format);

yuga("2024-01-31").add(1, "month").format("dddd, MMMM D"); // "Thursday, February 29"
yuga().tz("Asia/Tokyo").locale("fr").format("dddd D MMMM, HH:mm");

// Factories are immutable too: these return a new factory (`locale` is synchronous, it takes the packs the app imports), nothing is set globally.
const paris = yuga.locale(fr).tz.default("Europe/Paris");
paris("2024-05-15T12:00Z").format("dddd D MMMM, HH:mm"); // "mercredi 15 mai, 14:00"
```

[Try it in your browser](https://yuga.igan.dev/playground/), with every addon loaded.

**Why not just use Temporal?** Temporal has no format tokens, throws on loose strings, and its only start of a unit is `startOfDay()`. yuga adds those, makes calendars and durations easier to work with, and stays Day.js-compatible in its core, so moving from Day.js takes far less work than a rewrite. [More on when each fits](https://yuga.igan.dev/about/why-not-temporal/).

## Where Day.js gets it wrong

Day.js's `timezone` plugin carries one offset on the instance, so arithmetic that crosses a DST change lands on the wrong instant or on a time that doesn't exist. yuga reads the zone's real offset at every step. Each result below was run with Day.js 1.11.23 and yuga, in `TZ=UTC` and `TZ=Asia/Tokyo` (same output in both):

```ts
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { yuga as base } from "yugajs";
import { bounds, format } from "yugajs/addons";

dayjs.extend(utc).extend(timezone); // yuga has time zones in core
const yuga = base.with(bounds, format);

const f = "YYYY-MM-DD HH:mm Z";

// Add a day across the New York spring-forward (2024-03-10)
dayjs.tz("2024-03-09 12:00", "America/New_York").add(1, "day").format(f); // "2024-03-10 12:00 -05:00" (that's 13:00 EDT)
yuga.tz("2024-03-09 12:00", "America/New_York").add(1, "day").format(f); // "2024-03-10 12:00 -04:00"

// Add an hour across it
dayjs.tz("2024-03-10 01:30", "America/New_York").add(1, "hour").format(f); // "2024-03-10 02:30 -05:00" (a time that doesn't exist)
yuga.tz("2024-03-10 01:30", "America/New_York").add(1, "hour").format(f); // "2024-03-10 03:30 -04:00"

// Convert a moment to a zone, then add a day
dayjs("2024-03-10T06:30:00Z").tz("America/New_York").add(1, "day").format(f); // "2024-03-11 01:30 -05:00"
yuga("2024-03-10T06:30:00Z").tz("America/New_York").add(1, "day").format(f); // "2024-03-11 01:30 -04:00"

// Start of a day whose midnight doesn't exist (Sao Paulo, 2018-11-04)
dayjs.tz("2018-11-04 12:00", "America/Sao_Paulo").startOf("day").format(f); // "2018-11-04 00:00 -03:00" (skipped by the clocks)
yuga.tz("2018-11-04 12:00", "America/Sao_Paulo").startOf("day").format(f); // "2018-11-04 01:00 -02:00"
```

The rest of the differences, each on purpose, are on the [Day.js parity](https://yuga.igan.dev/about/dayjs-parity/) page.

## Cost

Brotli size of a typical import (a zoned `add` and `format`), each bundled and minified with Rolldown for the browser, except yuga's, which is core with the `format` and `locales` addons from the published `dist` (~8 kB; core alone ~5.7 kB):

|                                    | Brotli                            | Needs a Temporal polyfill      | Time zones built in   | Immutable           |
| ---------------------------------- | --------------------------------- | ------------------------------ | --------------------- | ------------------- |
| yuga                               | ~8 kB                             | Only without native `Temporal` | Yes                   | Yes                 |
| Day.js (core + `utc` + `timezone`) | ~4 kB (core alone ~3 kB)          | No                             | Plugins, over `Intl`  | Yes                 |
| date-fns (`format`, `addDays`)     | ~5 kB (~6 kB with `@date-fns/tz`) | No                             | Add-on `@date-fns/tz` | Yes (plain `Date`s) |
| Luxon (`DateTime`)                 | ~20 kB                            | No                             | Yes, over `Intl`      | Yes                 |

yuga is the largest of the small three: it spends bytes on a chained API, zones and `Intl` locales. Sizes are for the versions in this repo's `devDependencies`; the live numbers for every module are on [vitest.igan.dev/yuga](https://vitest.igan.dev/yuga/). No speed claims here; the benchmarks are in `benchmarks/`.

## Requirements

yuga needs the native `Temporal` API: Node.js 26+, Chrome 144, Firefox 139 or Safari 27.3 (the first versions that ship it). It doesn't bundle a polyfill. Elsewhere, load [`temporal-polyfill`](https://www.npmjs.com/package/temporal-polyfill) once, before anything imports yugajs:

```ts
import "temporal-polyfill/global"; // defines globalThis.Temporal only when it's missing
import { yuga } from "yugajs";
```

For TypeScript, the types use the global `Temporal` and reference TypeScript's `esnext.temporal` lib for it (add `"ESNext.Temporal"` to `lib` in `tsconfig.json` to say so yourself). A TypeScript without that lib needs the global types of `temporal-polyfill`.

Locales built from a language tag also read `Intl.Locale#getWeekInfo`, which is older than `Temporal` everywhere except Firefox, where it needs 153 (Node.js 24, Chrome 130, Safari 17). `temporal-polyfill` is needed in every browser before Temporal and in Node.js below 26, and is safe to always load. `@formatjs/intl-locale` is only for `getWeekInfo` (Firefox 139 to 152, language-tag locales), and the `Intl.DurationFormat` polyfill is optional (older browsers get `format()` output from the duration-format addon). CI tests the latest Chromium, Firefox and WebKit through Playwright. See [Install](https://yuga.igan.dev/start/install/#requirements) for its polyfill.

[Start here](https://yuga.igan.dev/start/install/), or [move from Day.js](https://yuga.igan.dev/migrate/from-dayjs/). Every push's tests, benchmarks and bundle size are on [vitest.igan.dev/yuga](https://vitest.igan.dev/yuga/). To help, see [CONTRIBUTING.md](CONTRIBUTING.md). If yuga saved you from a DST bug, a ⭐ helps others find it.

<br>

<a href="https://igan.dev"><img src="https://raw.githubusercontent.com/igan-project/atmospherics/main/brand/logo/igan-banner.svg" alt="igan" height="40"></a>

yuga is an [igan](https://igan.dev) library, MIT licensed.
