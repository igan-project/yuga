<!--
Notes for the next release, in Markdown. Write what the changesets can't say: an intro paragraph and
`###` sections ("### Breaking", "### Faster", ...). Commit them to `main` any time before the release.

When the "Version packages" pull request is built, `.github/release-notes.ts` moves everything under
this comment into the top of the new version in `CHANGELOG.md` (above "### Minor Changes"), where the
pull request body and the GitHub release get it, and clears this file. Merging that pull request
keeps the clearing. Leave this comment in place.
-->

0.5.0 makes core only the engine. Everything else is an addon that you install, so an app that only reads and moves dates ships about a third less. It is a breaking release with no deprecated aliases: the [upgrade guide](https://yuga.igan.dev/start/upgrade/) lists every change.

### Breaking

Extensions and plugins are now addons, imported from `yugajs/addons`. `extend` and `plug` are gone. `yuga.with(...)` returns a new factory and never changes the old one.

```diff
- import { yuga } from "yugajs";
- import { isToday } from "yugajs/extension/is-today";
- import { minMax } from "yugajs/plugin/min-max";
- yuga.extend(isToday);
- yuga.plug(minMax);
+ import { yuga as base } from "yugajs";
+ import { isToday, minMax } from "yugajs/addons";
+ export const yuga = base.with(isToday, minMax);
```

Types follow the factory. There is no global augmentation: `base().isToday()` is a type error, `yuga().isToday()` is not.

Much of the old core is now in addons: `format`, `bounds` (`startOf`, `isBefore`, ...), `diff`, `setters`, `get`, `locales`, and `lenientParse` and `rfc2822` for strings that are not ISO 8601. The [guide's table](https://yuga.igan.dev/start/upgrade/#which-addon-each-method-needs) lists them all. Without `setters`, JavaScript code that calls `date.month(3)` only reads the month.

```diff
- yuga("2024/05/15").isValid();                  // true
+ base("2024/05/15").isValid();                  // false
+ base.with(lenientParse)("2024/05/15").isValid(); // true
```

A locale is chosen on a new factory and registered with `yuga.define`. The same goes for the default time zone and the calendar.

```diff
- yuga.locale("fr");                             // changes yuga
- yuga.tz.setDefault("Asia/Tokyo");
- yuga.locale("x-team", { ...yuga.en, name: "x-team", weekStart: 1 }, true);
+ const french = yuga.locale("fr");              // yuga stays English
+ const tokyo = yuga.tz.default("Asia/Tokyo");
+ yuga.define({ locales: { en: { weekStart: 1 } } }); // for every factory; call it on one with `locales`
```

The system time zone is read once, on first use. Set `TZ` before the process starts, or use `.tz(zone)`.

```diff
  process.env.TZ = "Asia/Tokyo";                 // was Europe/Paris, and yuga was used
- yuga("2024-01-01 12:00").format("Z");          // "+09:00"
+ yuga("2024-01-01 12:00").format("Z");          // "+01:00"
```

Recurrence rules have new names. The RRULE properties are the same, but `includeStart` and the time zone of all-day rules are written as `X-` properties, which 0.4.0 doesn't read.

```diff
- yuga.recurrence({ freq: "monthly", byDay: "-1FR", except: ["2024-02-23 09:00"] }, "2024-01-01 09:00");
+ yuga.recurrence(
+   { frequency: "monthly", byDay: { weekday: "friday", nth: -1 }, exclude: ["2024-02-23 09:00"] },
+   "2024-01-01 09:00"
+ );
```

A rule reads a date without an offset, such as `rule.next("2024-01-03T08:00")`, in its own time zone, not the system's.

Other renames:

- `bySetPos`, `byWeekNo`, `maxOccurrences`: `byPosition`, `byWeekNumber`, `maximumOccurrences`
- `rule.includes()`, `rule.occurrences()`: `rule.contains()`, `rule.iterate()`
- the `shift` plugin and `yuga.shifted()`: `periods` and `yuga.periods()`
- `prevBusinessDay()`: `previousBusinessDay()`
- `arraySupport`, `bigIntSupport`, `objectSupport`, `plainDateSupport`: one `inputs` addon
- `pluralGetSet` is removed.

The types need TypeScript 6 or later. On 5.x, set `skipLibCheck` and import `temporal-polyfill/types/global`. On 6 or later, remove that import if you have it: the types use TypeScript's own `Temporal`, and the two are duplicate identifiers.

### Rules in words

`rule.humanize()` describes a rule in the language of its locale.

```ts
const rule = yuga.recurrence(
  { frequency: "weekly", interval: 2, byDay: ["monday", "wednesday"], count: 10 },
  "2024-05-13 09:30"
);

rule.humanize({ zone: false }); // "every 2 weeks on Monday and Wednesday at 9:30 AM for 10 times"
```

With a [locale pack](https://yuga.igan.dev/guides/locales/#locale-packs), another language reads as a full sentence too. Without one it is still in its own words, in a shorter form, such as Japanese "2 週間 · 月曜日、水曜日 · 9:30 · 10×".

### Rules in other calendars

`calendar` (`RSCALE` in text) repeats a rule in the Hebrew, Chinese, Persian and other calendars. It needs the `chronology` addon.

```ts
yuga.recurrence({ frequency: "yearly", calendar: "hebrew", count: 3 }, "2025-04-13").all();
// 15 Nisan each year: 2025-04-13, 2026-04-02, 2027-04-22
```

### Do two rules conflict?

The new `recurrenceConflicts` addon answers it, for most pairs by calculation, also when the rules never end.

```ts
const weekly = yuga.recurrence(
  { frequency: "weekly", byDay: "monday", duration: "PT1H" },
  "2024-05-06 09:00"
);
const monthly = yuga.recurrence(
  { frequency: "monthly", byMonthDay: 20, duration: "PT2H" },
  "2024-05-20 08:00"
);

weekly.conflicts(monthly); // { conflict: true, decided: true, at: 2024-05-20 09:00, method: "calculated" }
```

### How long an occurrence lasts

A rule now takes a `duration`. `contains` looks inside each occurrence, and with the `interval` addon `intervals` lists them.

```ts
weekly.contains("2024-05-13 09:30"); // true
weekly.intervals("2024-05-01", "2024-05-15"); // 6 May 09:00 to 10:00, 13 May 09:00 to 10:00
```

### Observable time

The `observable` addon emits the time at each wall-clock boundary, and the future occurrences of a rule with `rule.observe()`. It works with `for await`, `AbortSignal`, RxJS and React and Svelte stores.

```ts
const stop = yuga.every("minute").subscribe((now) => console.log(now.format("HH:mm")));
```

### Also new

- `custom-chronology` adds calendars that `Temporal` does not have, such as a fiscal 4-4-5 calendar.
- `yuga.recurrence(text, start, true)` reads strictly: a rule that deviates from RFC 5545 is invalid.
- `a.with(b)` combines two factories.
- A duration has `isValid()`: `yuga.duration("x")` is invalid, not zero.

With `temporal-polyfill`, a locale's week methods no longer throw on Node.js 20 and 22. Calendars other than ISO and Gregorian need `temporal-polyfill/full/global`, and in development the `chronology` addon warns when a calendar is missing.

### Same text in every engine

Browsers carry different locale data, Safari most of all. A locale pack gives the same CLDR text everywhere, and you only ship the ones you import. Everything works without them, in every locale: the text is then the engine's own.

```ts
import fr from "yugajs/locale/fr";

const french = base.with(format).locale(fr);

french("2024-05-15").format("dddd D MMMM"); // "mercredi 15 mai"
```

### Smaller and faster

Brotli, bundled and minified for production with Rolldown:

| What the app imports           | 0.4.0   | 0.5.0   |
| ------------------------------ | ------- | ------- |
| core                           | 9.0 kB  | 5.8 kB  |
| core and `format`              | 9.0 kB  | 9.7 kB  |
| addons for all of 0.4.0's core | 9.0 kB  | 12.9 kB |
| core and recurrence            | 14.0 kB | 27.2 kB |

The savings are for apps that leave addons out. `format` with its locales, and recurrence rules with all that is new in them, are larger than before. Local date strings, and dates in the system time zone, are read faster.

### Fixed

- All-day rules in UTC read back the same in any system time zone.
- `exclude`, `dates` and `until` of a rule are read in the rule's time zone, not the system's.
- `interval.count("hour")` counts both passes of a repeated hour in Chatham.
- Parsing a date with a week that does not contain it gives an invalid date.
- `preciseDiff` gives the same result when the other instance is in another time zone, around a fall back.
- `between()` and `previous()` of hourly, minutely and secondly rules agree with `all()` around a clock change.
- `duration.toTemporal()` no longer gives 1000 nanoseconds for a fraction of a millisecond.
