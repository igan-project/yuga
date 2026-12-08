# yugajs

## 0.3.0

### Minor Changes

- e2837fc: `yuga.$.hook(name, wrap)` adds a hook on top of the one already set, so several extensions can share `parseString`, `zoneOf`, `preparse`, `postformat` and `parseFormat`: `wrap` gets the previous hook and returns the new one. `parseString` and `zoneOf` fall back to the previous hook when they have no answer, the others transform its output. `iso`, `pre-parse-post-format` and `localized-format` set theirs with it, so an extension of yours that reads other strings no longer turns `yuga("2024-W20-3")` invalid (or the other way around). Assigning a hook directly still replaces it.
- 8f0e6d7: `$months` and `$monthsShort` are part of `yuga.Locale`: the month names used inside a date (`D MMMM`, Russian's genitive "мая" next to the standalone "май"), which `Intl` locales already had and a custom locale can now supply with types.
- 9b0cc36: `yuga.$.cascade` is removed. It was never a hook an extension could use: it had to write an instance's internal field cache, which the public types don't expose, nothing overrode it, and its documentation was wrong. Instances compute their unit fields themselves on the first read, as before.
- b8b110a: Removed `yuga.$.short`, the unit lookup table no extension used: it was typed as 30 fixed keys but gained mixed-case spellings at runtime. Use `yuga.$.unit(name)` instead (`yuga.$.short.hours` is `yuga.$.unit("hours")`).
- 84d6340: Extensions and plugins are given both targets: an extension is called with `(config, yugaClass, factory)` and a plugin with `(config, factory, yugaClass)`, and `yuga.YugaClass` is typed with its `prototype` and the static `create(epoch, zone, localeName?, temporal?)`. An extension can create instances and reach core's hooks from its arguments, without importing `Yuga` or `yuga` from `yugajs` (`is-today` does).

### Patch Changes

- e1be61b: The caches of compiled templates are bounded: `format` keeps 1000 templates, `custom-parse-format` 1000 formats and `localized-format` 256 expanded formats per locale, a full cache is dropped and refilled. Formatting 300,000 distinct templates (`"[order 123] HH:mm"`) grew the heap by 62 MB. Parsing with a format named as a property of `Object.prototype` (`"toLocaleString"`) no longer throws with `localized-format`.
- d09ee15: The `duration` plugin's types no longer take the quarter and the date as units: `yuga.duration({ quarters: 1 })`, `yuga.duration(1, "quarter")` and `{ D: 1 }` are `NaN` at runtime (the same as Day.js) and are now type errors. The new `yuga.DurationUnit` is every spelling of the units a duration has, and `yuga.DurationObject` takes its capitalized spellings too (`{ Hours: 1 }`).
- 07784ac: `yuga(number)`, `yuga(Date)`, `yuga()`, `yuga.unix` and comparisons with them keep their fast path once `yugajs/extension/iso` is installed. `yuga.$.zoneOf` is only asked for string parsables (the only ones `iso` reads), so setting it no longer sends every other parsable the slow way.
- f15ccdd: `isBetween` reads string bounds in the default time zone (`yuga.tz.setDefault`), the same as `isBefore` and `isAfter`: it read them in the system's, so an instance could be after one bound and before the other without being between them. Core exposes how it reads the argument of a comparison as `yuga.$.epoch(parsable)`, the epoch milliseconds of a parsable without creating an instance, which `isBetween` and `calendar` now use.
- eed1b87: At most 512 tags are built into locales out of `Intl`: every valid BCP 47 tag is a locale, private-use ones too (`en-x-u123`), so an application that passed tags from its users to `locale()` registered every one of them. Another tag is unknown after that, the same as an invalid one. Locales registered with an object aren't limited, and a registered name always resolves.
- cd274b8: Faster parsing of formats with several names of a locale (`dddd D MMMM YYYY hh:mm A`): `custom-parse-format` resolves the locale once per string instead of once per name, about 5% faster with three names.
- dc7a57a: Parse tokens are read longest first, whatever order they were added to `yuga.$.parseTokens` in: with `EE` added after `E`, `"YYYY EE"` read `"2024 15"` as January 1st. A custom `YYY` no longer shadows `YYYY`.
- e4fa0a8: `require("yugajs")` works, with every subpath (`yugajs/extension/*`, `yugajs/plugin/*`): the `exports` resolved scripts under the `import` condition only, so `require` threw `ERR_PACKAGE_PATH_NOT_EXPORTED`. They now resolve by `default` (after `types`), the build is still ES modules only, loaded by Node.js's `require(esm)` (Node.js 22.12 and later, 20.19 and later). `yugajs/package.json` is exported too.
- a2a50e9: `object-support` no longer wraps `Yuga.prototype.set`: `set({ hour: 1 })` goes through a new `set` handler of `yuga.$.handlers` (by the object's constructor, like `add`), so `set` of a unit and every unit setter skip the wrapper's extra call. An object given to `set` without a handler is read as before.
- 19fa057: `yuga.plug` takes an optional config the same as `yuga.extend` (a `Plugin<Config | undefined>` can be plugged with or without one), both share the new `yuga.ConfigArgs` type. The built-in extensions without a config are typed `Extension<undefined>` (they were `Extension<void>`, and `localizedFormat` a plain function), so `yuga.extend(iso, undefined)` is now a type error.
- 8d14e10: A format token's name can be any text: `yuga.$.formatToken("+", …)` threw an invalid regex `SyntaxError`, and so did every `formatToken` call after it. Names are matched as written (in `yuga.$.parseTokens` and `yuga.$.tokensMap` too), and an empty name throws a `RangeError`.
- 8cf56e6: Faster unit fields when an application reads several time zones in turn: each time zone keeps the offset window of its last lookup, so going back to a time zone no longer searches its cache again (`date.tz(zone).hour()` alternating two time zones is about 17% faster).

## 0.2.3

### Patch Changes

- c55caea: `YY` keeps the sign of a negative year, the same as Moment.js: the year -1 is `-01`, it was `01` (which reads as 2001). A year ending in 00 is still `00`.

## 0.2.2

### Patch Changes

- 635da83: Faster invalid strings: a string without a digit skips `Date.parse`, which reads no date without one in any engine, and a string with an offset that `Date` can't read is no longer parsed twice.
- 6b06f06: Faster unit fields in UTC and named time zones: the first read of an instance's year, month, day or time computes them with integer arithmetic instead of a `Date` and its eight getters, about twice as fast. Core is smaller (7.12 kB to 6.96 kB brotli), and the built-in `en` locale's month and weekday names are built from `Intl` on first use, the same as every other locale's.
- decc4e5: Faster `week()` and the `W`/`WW` format tokens' ISO week: the date's fields are read once instead of through four getters. `week()`, `quarter()` and `daysInMonth()` use integer arithmetic only, and `utcOffset()` without arguments is small enough to inline, which matters most on x86 CPUs.
- dd2f1d6: Faster `set` and `add` of short units in the system time zone (`millisecond(5)`, `hour(5)`, `add(1, "day")`, `startOf("day")`…): the offset is checked against `Date` once instead of twice for the same epoch.

## 0.2.1

### Patch Changes

- 782a9d3: Declare `"sideEffects": false`, so bundlers drop an extension or plugin an app imports without using (importing only defines it, `yuga.extend` and `yuga.plug` install it). `constructor.name` of an instance reads `Yuga` (and a duration's `Duration`) in the minified bundle instead of a letter that changed with every build.
- 3b06f8c: Ship the types that core's declarations augment to apps. `dist/index.d.ts` didn't load `dist/declarations` (or `yuga.Extension` and `yuga.Plugin`), so in an app `yuga.Locale` had none of its fields and a custom locale didn't type-check.

  An instance can be typed as `Yuga` (`const day: Yuga = yuga()`, like Day.js's `Dayjs`): the class no longer declares a private `$d`, which made `yuga()`'s result not assignable to it.

  `yuga.plug(localeData)` now loads the `LocaleData` type (`yuga.localeData()` returned an unresolved `LocaleData`), and `yuga.extend(extension, config)` rejects a config for an extension that takes none, as `yuga.plug` does.

## 0.2.0

### Minor Changes

- d8815b9: Add the `yugajs/extension/advanced-format` extension: the format tokens `X`, `x`, `k`, `kk`, `wo`, `gggg`, `GGGG`, `z` and `zzz` of Day.js's `advancedFormat` plugin.
- 3a3a8bf: Add the `yugajs/extension/array-support` and `yugajs/extension/object-support` extensions: `yuga([2024, 4, 15])` and `yuga({ year: 2024, month: 4 })` parse, and `set`, `add` and `subtract` take objects (applied in key order), the same as Day.js's `arraySupport` and `objectSupport`. Years 0-99 stay as written.
- 3581a10: Add the `yugajs/extension/calendar` extension with `.calendar(referenceTime?, formats?)`, Day.js's `calendar` plugin. `en` is Day.js's templates, other locales are built from `Intl`.
- 2eba5c2: Add core hooks for extensions: `yuga.$.handlers` (`parse` and `add` handlers by constructor, for the parsables and the `add` / `subtract` values core doesn't read), and `yuga.$.preparse`, `yuga.$.parseFormat` and `yuga.$.postformat`. `formatToken` formatters get a third argument, the formatter, to format a template without `postformat`. `array-support`, `object-support`, `pre-parse-post-format`, `localized-format` and the `duration` plugin use them instead of wrapping `yuga.$.parse`, `add`, `subtract` and `format`, so the order extensions are installed in no longer matters and the wrappers' cost on every `yuga(…)`, `add` and `format` call is gone.
- cd61476: **Breaking:** format parsing moves out of core into `yugajs/extension/custom-parse-format`, the same split as Day.js's `customParseFormat` plugin. Core is 1,175 B smaller (7,600 → 6,425 B brotli), and the extension is 1,649 B. Format-less parsing stays in core (ISO 8601, Day.js's loose `YYYY-MM-DD HH:mm:ss.SSS` strings, the `Date.parse` fallback, numbers, dates, Temporal values), and so does `format()` with all its tokens.

  Without the extension, a string with a format is invalid (`NaN`), never a throw. That covers `yuga(string, format)`, a list of formats, strict parsing, `{ format }` options, `yuga.utc(string, format)` and `yuga.tz(string, format, zone)`.

  Migration: apps that parse formats install the extension once, before parsing:

  ```ts
  import { yuga } from "yugajs";
  import { customParseFormat } from "yugajs/extension/custom-parse-format";

  yuga.extend(customParseFormat);
  yuga("15/05/2024", "DD/MM/YYYY"); // as before
  ```

  - `yuga.$.tokensMap` and `yuga.$.parseTwoDigitYear` are set by the extension, they're no longer on `yuga.$` without it.
  - `localized-format` still expands `L`, `LT`… when parsing, through `yuga.$.parseFormat`, which the extension now calls. `weeks` still parses `w` and `ww`, through `yuga.$.parseTokens`, which the extension now reads. Install them with it, in any order.
  - Values that aren't strings ignore the format, strict parsing included: `yuga(date, "YYYY-MM-DD", true)` is the date, it used to be invalid.
  - New on `yuga.$`: `parseFormatted(input, config, timeZone)`, the hook core calls for strings with a format (set by the extension), and `fromWall(wall, timeZone)`, the epoch milliseconds of wall-clock values.
  - `Config` has `strict`, and its `format` can be a list of formats (`yuga(string, { format: [...], strict: true })`).

- 954e3d4: Add the `yugajs/plugin/duration` plugin: Day.js's `duration` (`yuga.duration()`, `yuga.isDuration()`, `humanize`, `format`, `toISOString`, `instance.add(duration)`) plus `toTemporal()`.
- ad34ddf: Add `yuga.$.unit(name)` and `yuga.$.localeOf(instance | config)` for extensions and plugins: the unit normalization of the methods, and the locale of an instance or a config.
- 8a1bf2e: Add `yuga.$.formatToken(token, formatter)`, so plugins and extensions add format tokens (or replace one). Templates already used are compiled again with the new token.
- 4b14c15: Add the `day-of-year`, `is-leap-year`, `to-array`, `to-object` and `plural-get-set` extensions, Day.js's `dayOfYear`, `isLeapYear`, `toArray`, `toObject` and `pluralGetSet` plugins, reading the instance's fields in its time zone.
- a8e5481: Add the `yugajs/extension/is-between` extension: `.isBetween(a, b, unit?, inclusivity?)`, matching Day.js's `isBetween` plugin (bounds in either order, `"()"`, `"[]"`, `"[)"` and `"(]"`).
- dc4fed9: Add the `yugajs/extension/is-today` extension with `.isToday()`, `.isTomorrow()` and `.isYesterday()`, compared with today in the instance's time zone (Day.js uses the system's).
- 26386c5: ISO 8601 and RFC 9557 parsing (#118):

  - Core: leap seconds (`23:59:60` is `23:59:59`, the same as Temporal) and lowercase `t` / `z` are read the same in every engine, ordinal dates (`2024-136`) are invalid instead of `2025-01-06`, and `toISOString(true)` keeps the instance's offset (Moment.js's).
  - New `yugajs/extension/iso`: RFC 9557 strings, Temporal's `toString` (`2024-05-15T10:20:30+02:00[Europe/Paris]`, read in that time zone, so `yuga(instance.toTemporal().toString())` is the same instance), the basic format with an offset, `+02` and `+05:30:15` offsets, comma fractions, and week (`2024-W20-3`) and ordinal (`2024-136`) dates, the same as Temporal.

  Core hooks `yuga.$.parseString` (strings core can't read) and `yuga.$.zoneOf` (the time zone of a string), which the extension uses.

  Core size: 7453 → 7599 B brotli (`pnpm size` 7.44 → 7.58 kB), the extension is 618 B.

- e5c2d2a: Add the `yugajs/plugin/locale-data` plugin (`yuga.localeData()`, `yuga.months()`, `yuga.weekdays(localeOrder?)`…, `yuga.updateLocale()`, Day.js's `localeData` and `updateLocale`) and the `yugajs/extension/locale-data` extension (`.localeData()`).
- 926ee9b: Add the `yugajs/extension/localized-format` extension: the `LT`, `LTS`, `L`, `LL`, `LLL`, `LLLL` format tokens and their short forms (`l`, `ll`, `lll`, `llll`) in formatting and parsing. `en` matches Day.js, other locales come from `Intl`.
- 3a9fb1f: Add the `yugajs/plugin/min-max` plugin: `yuga.min()`, `yuga.max()` (Day.js's `minMax`) and `yuga.median()`, for instances or any parsable, spread or as an array.
- 62a1e04: Support BigInt epoch milliseconds (`yuga(1715767200000n)`, `yuga.unix(1715767200n)`), and add the `yugajs/extension/buddhist-era` (`BBBB`, `BB`) and `yugajs/extension/pre-parse-post-format` extensions.
- 63be177: Parse weekday names (`dd`, `ddd`, `dddd`) and the tokens `S`, `SS`, `Y`, `w`, `ww` and `Z` with hours only, add strict parsing (`yuga(value, format, strict)`, `yuga(value, format, locale, strict)`), lists of formats (`yuga(value, ["DD/MM/YYYY", "YYYY-MM-DD"])`) and `yuga.$.parseTwoDigitYear`.
- 5bffa8f: **Breaking:** `Temporal.PlainDate`, `Temporal.PlainDateTime` and BigInt parsables move out of core into two extensions, which saves 85 B (brotli) of core (7599 → 7514 B). Apps that pass them install the extension:

  - `yuga.extend(plainDateSupport)` from `yugajs/extension/plain-date-support` reads `Temporal.PlainDate` and `Temporal.PlainDateTime` in the instance's time zone, in any calendar, as before (325 B).
  - `yuga.extend(bigIntSupport)` from `yugajs/extension/big-int-support` reads BigInt epoch milliseconds, Day.js's `bigIntSupport` (116 B).

  Without them these values are invalid, not a throw. `Temporal.ZonedDateTime` and `Temporal.Instant` stay in core, and so does `yuga.unix(bigint)`. Any other parsable the `Date` constructor throws on (`Temporal.PlainTime`, a handler that throws) is now invalid too.

  `array-support` and `object-support` read their wall clock without building a `Temporal.PlainDateTime`, about 18% faster (`yuga([2024, 4, 15])` 505 → 408 ns) and smaller (339 → 308 B and 452 → 443 B).

  The `iso` extension hands core its wall clocks as an ISO string (3 fraction digits) rather than a `Temporal.PlainDateTime`, so it works without `plain-date-support`.

- dc604ac: Add the `yugajs/extension/relative-time` extension: `fromNow`, `from`, `toNow` and `to`, Day.js's `relativeTime` plugin with its `thresholds` and `rounding` options. Locales other than `en` use `Intl`.
- 627968c: **Breaking:** the instance fields have shorter names, which saves 48 B (brotli) of core together with the `Yuga.create` change below: `$epoch` is now `$e`, `$zone` is `$z`, `$locale` is `$l`, `$Temporal` is `$T` and `$valid` is `$v`. Extensions that read the old names need to use the new ones; the methods (`valueOf()`, `tz()`, `locale()`, `toTemporal()`, `isValid()`) are unchanged.

  **Breaking:** `Yuga.create(epoch, zone, localeName?, temporal?)` takes the locale before the zoned date time cache (it was `Yuga.create(epoch, zone, temporal?, localeName?)`), so passing a locale no longer needs an `undefined` in between.

- 85c8918: Add the rest of Day.js's `utc` and `timezone` plugins to core: `yuga.utc()`, `.isUTC()` (the names of UTC are canonicalized to `"UTC"`), the `.utcOffset(offset, keepLocalTime?)` setter, `.local(keepLocalTime?)`, `yuga.tz.guess()`, `yuga.tz.setDefault()` and `.offsetName()`.
- 41a8277: Add the `yugajs/extension/weeks` extension with `weekday`, `isoWeekday`, `isoWeek`, `isoWeekYear`, `weekYear` and `isoWeeksInYear`, the same as Day.js's week plugins.
- 71007ee: **Breaking:** the week format tokens `w`, `ww` (the locale's week) and `W`, `WW` (the ISO week), and parsing `w` and `ww`, move from core to `yugajs/extension/weeks`, where Day.js has them (its `weekOfYear` and `isoWeek` plugins). Templates and formats that use them need `yuga.extend(weeks)`; without it they are literal text (`format("w")` is `"w"`), the same as Day.js. Core is 74 B smaller (7527 → 7453 B brotli), the extension grows by 218 B (358 → 576 B). `week()`, `quarter()` and `yuga.$.weekOfYear` stay in core.

  Add `yuga.$.parseTokens`, the format parsing tokens of extensions: `(yuga.$.parseTokens ??= {})[token] = [pattern, apply]`, where `apply(wall, raw, locale)` changes the parsed wall-clock values once the date is known. `weeks` uses it for `w` and `ww`.

### Patch Changes

- 2da17bf: Faster unit getters (`year()`, `month()`, `quarter()`, …). Each accessor is its own function, so reading one unit no longer slows the others, and instances from `Yuga.create` share the hidden class of `new Yuga()`.
- bad4729: Faster setters (`hour(5)`, `date(5)`, `day(2)`, `set`), `startOf`/`endOf` and `add` of days and weeks. Inside one UTC offset the result is computed from the epoch without building a `Date`, DST transitions and the ends of the range keep the previous path.
- 6bc889b: Formats with many unclosed brackets (`"[[[[…"`) no longer take quadratic time in `format`, format parsing, `localizedFormat` and `duration.format` (a 50,000-character template took about 2 s, it now takes about 20 ms). Text in brackets is literal up to 256 characters.
- 8b75c45: Faster `yuga()`, `yuga(number)`, `yuga(Date)`, `yuga.unix()` and comparing with a `Date` (`isBefore(new Date())`): no config object is built for them. Extensions that replace `yuga.$.parse` or `yuga.$.zone`, or set `yuga.$.zoneOf`, still see these calls.
- 4ede54f: DST fixes, checked against Temporal at every transition of 14 time zones:

  - `set` and the unit setters (`hour(n)`, `minute(n)`, `date(n)`, `month(n)`, …) keep the instance's offset in the repeated hour of a DST fall back when it is still valid for the new wall clock, like Temporal's `with` and Luxon: `minute(0)` of the second 01:30 is now the second 01:00 (it was the first, an hour earlier). Day.js and Moment.js give the first one.
  - `add(0, "day")` (and months, years) is the same instant, like Temporal's `add`, instead of moving the second 01:30 to the first.
  - `startOf` / `endOf` of `hour`, `minute` and `second`, and comparisons by them, are wall-clock boundaries (Temporal's `round` with `"floor"`) across offset changes that aren't whole hours: 01:30+10:30 on Lord Howe's DST end starts its hour at 01:00+11:00 (it was 01:30+11:00).
  - `set` and the setters are 10-20% faster in the system's time zone and in named time zones.

- 28fd952: `yuga.duration` is faster: from milliseconds 47 → 29 ns, from an object 76 → 59 ns, from an ISO string 264 → 125 ns, and `duration.add(5, "minutes")` 47 → 28 ns. The constructor only balances a number, objects, ISO strings and `Temporal.Duration`s are parsed outside it (a small constructor is inlined), an ISO string is matched once (not `test` then `exec`) into one object literal, and every duration has the same shape. The duration plugin is 1 B smaller (1653 → 1652 B brotli), core is unchanged.
- 9076ba9: Faster `get(unit)`: the unit fields are read straight from the cache, and mixed-case spellings such as `get("Hour")` are resolved once instead of lowercased on every call.
- c7e20fe: `yugajs/extension/iso`: strings with many RFC 9557 annotations that don't match (`"…[!a=b][!a=b]…x"`) no longer take exponential time (code scanning alert 8). An annotation's name can't start with `!` or contain `[`; every valid annotation reads as before.
- 2803326: Faster first use of an `Intl` locale, string parsing and `yuga.extend`. An `Intl` locale builds its `weekStart`, `yearStart` and `ordinal` on first read, like its names, with getters shared by every locale, so resolving one is 2.4x faster (2.9 → 1.2 µs). A trailing `Z` in a parsed string is found without a regex: local strings parse 10% faster, UTC, offset and invalid strings 6-9%. `yuga.extend` and `yuga.plug` no longer build a closure per call (13-20% faster on first install). Core is 51 B larger (6872 → 6923 B brotli).
- f172a11: Use the month names of a date after a day and a period or a comma (`D. MMMM`, Czech's "15. května", also the localized `LL`).
- b5d422c: ISO 8601 expanded years (a sign and 6 digits) are read and written as ISO 8601, an intentional difference from Day.js (see `docs/dayjs-parity.md`):

  - Parsing `"-000001-01-01T10:00"` gives the exact wall clock in the instance's time zone (local, `yuga.utc` or `yuga.tz`), or at its offset (`Z`, `+02:00`) with an ISO 8601 fraction (`.5` is 500 ms). It went through `Date`, which reads the time in the system's time zone even for `yuga.utc` (off by the local mean time, 4:56:02 in New York), and WebKit's `Date` reads `-000001` as the year 1. They are read by Day.js's regex, which now takes the expanded year and an offset. A date alone (`"-000001-01-01"`) is now midnight in the instance's time zone like `"2024-05-15"`, it was UTC midnight.
  - `YYYY` writes years outside 0-9999 with a sign and 6 digits (`-000001`, `-000100`, `+010000`), the same as `toISOString()` and Temporal's `toString()`, so `format()` and `toISOString()` agree. They were `00-1`, `-100` and `10000`. `YYYY` parses them back. `YY` is the last 2 digits of that year: `01` for -1 (it was `-1`) and `05` for 5 like Moment.js (it was `5`).

  Core size: 6949 → 7006 B brotli (`pnpm size` 6.92 → 6.98 kB). Parsing 4-digit strings is unchanged in speed, and `format()` is faster (the default template 67 → 55 ns): years 1000-9999 skip the padding.

- 1026da2: `plain-date-support` reads wall clocks with core's `yuga.$.fromWall`: `Temporal.PlainDateTime` and `PlainDate` past the last (or before the first) UTC day that are still in the range in their time zone are valid again (they were `NaN` since #130), and reading them is faster (in a named time zone 404 → 126 ns, local 256 → 192 ns). The extension is 325 → 216 B brotli.
- 1b9e7cb: Fixes at the ends of the range of dates (±8.64e15 ms), found by the fast-check properties (#122):

  - A wall clock past the last UTC day in a time zone east of UTC (or before the first one west of UTC) is no longer invalid when its instant is in the range. `yuga(8.64e15, { zone: "Asia/Tokyo" }).tz("Pacific/Chatham", true)` gave `NaN`, it is now 8639999986500000 (Temporal's). The same goes for `set`, `add`, `startOf` / `endOf` and parsing in a time zone near the ends.
  - `startOf` / `endOf` of hours, minutes and seconds past the range are invalid, the same as `add`, Day.js and Moment.js. `yuga(8.64e15).endOf("s")` was 8640000000000999 and valid (formatted `"0NaN-NaN-…"`).
  - `diff(…, { exact: true })` in days or longer no longer throws Temporal's `RangeError` from the ends of the range. It is still Temporal's `until` wherever Temporal can total it, and `NaN` where Temporal can't (the unit after the whole ones ends past the range).

  No speed change on the rest of the range, the edge handling only runs once a value is out of it. Core size: 7600 → 7664 B brotli (`pnpm size` 7.58 → 7.64 kB).

- 80ae537: Core is 88 B smaller (6960 → 6872 B brotli), with no change in speed: `fromWall` and `toISOString` read their UTC fields through `fieldsAt`, the `Intl` part lookups (month names, day periods, time zone names) share one helper, an exact `diff` always uses Temporal's `total`, and parsing with several formats reuses the single-format path.
- 4217926: `toString()` in a time zone other than the system's no longer breaks near the ends of the supported range (`yuga.tz(-8.64e15, "America/New_York")` gave `"Inv undefined Date undefined undefined …"`). It is built from the cached fields instead of a `Date` shifted by the offset, which is also faster (1105 → 710 ns, 965 → 570 ns in UTC). `offsetName()` in the system's time zone now follows runtime changes to `TZ` the same as `Date` and `toString()` (its formatter was cached for the first system time zone), at the cost of a `Temporal.Now.timeZoneId()` per call (about 600 → 780 ns).

  `yuga.tz.setDefault(zone)` now always means that zone, even when it is the system's: it no longer becomes `undefined` (the system's time zone), so new instances stay in it when `TZ` changes at runtime. `setDefault()` and `setDefault(undefined)` still follow the system's time zone. The trade-off: with the default set to the system's own zone, instances take the named time zone path, creating one is unchanged (about 21 ns) but the first getter takes about 140 ns instead of 60 ns (`format()` 213 → 258 ns). Without a default nothing changes.

  Core size: 6928 → 6920 B brotli (`pnpm size` stays 6.9 kB).

- b6f68df: The unit getters (`millisecond()` … `year()`) read the fields cache by index instead of one shared `this[unit]` lookup that turns megamorphic once a few units are read: in UTC and other time zones 17.6 → 9.8 ns, `week()` 15.3 → 8.8 ns, and the setters 8–24% faster (core +23 B brotli).
- 59ab93c: Faster `week()`: the days of the year are computed once instead of up to three times.
- ff812b4: `offsetName()` is twice as fast (1380 → 690 ns) and `toString()` in a time zone other than the system's a third faster (1900 → 1200 ns): the time zone name is sliced from `Intl.DateTimeFormat#format` instead of `formatToParts`. Core is 10 B larger (6872 → 6882 B brotli, `pnpm size` still 6.85 kB).

## 0.1.0

### Minor Changes

- 68d4952: Move to Temporal and reach Day.js core parity: parsing (ISO 8601, loose strings, custom formats), get/set, manipulation, queries, `diff`, formatting in any `Intl` locale, time zones and Temporal conversions, in 6.15 kB brotli. Needs native `Temporal` (Node.js 26+) or `temporal-polyfill`.

### Patch Changes

- 3ee1481: Parse locale meridiems with `A` / `a`: `Intl` locales' words (`ДП`, `午後`, `a. m.`) now read back instead of making the date invalid. Meridiems are matched case-insensitively against the locale's own words, and other words are invalid.
