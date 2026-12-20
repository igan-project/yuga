# yugajs

## 0.4.0

0.4.0 widens yugajs from a Day.js replacement to one that also replaces the common Moment.js plugins, and makes yugajs behave the same in every engine. It is a breaking release; see the changelog for every breaking change.

### Breaking

Nothing throws, hangs or runs out of memory: bad input gives an invalid instance, `NaN`, `false`, `[]` or `null`, and an API with no value returns `null`, never `undefined`. Adding a duration works like Temporal: the years and months move together, and the end of the month is clamped once.

```diff
- dayjs("2024-05-15").add(1, "foo");                                // adds 1 millisecond
+ yuga("2024-05-15").add(1, "foo").isValid();                       // false
- dayjs("2020-02-29").add(dayjs.duration({ years: 1, months: 1 })); // 2021-03-28
+ yuga("2020-02-29").add(yuga.duration({ years: 1, months: 1 }));   // 2021-03-29
```

`duration.format` drops extra digits instead of rounding, like `Intl.DurationFormat` and Temporal. `roundingMode` brings rounding back, `precision` takes 0 to 9, and `useSignificantDigits` is gone.

```diff
- moment.duration(5_970_000).format("h:mm");                                 // "1:40"
+ yuga.duration(5_970_000).format("h:mm");                                   // "1:39"
+ yuga.duration(5_970_000).format("h:mm", { roundingMode: "halfExpand" });   // "1:40"
```

Also breaking:

- `locale()` is the language only: `locale("he-u-ca-hebrew").locale()` is `"he"`. The calendar of a tag is read with `chronology()`.
- `Yuga.create(epoch, zone, locale, chronology?, temporal?)` takes the chronology before the Temporal date.
- `yugajs/extension/array-support` no longer exports `wallToEpoch`; use `yuga.$.fromWall(wall, timeZone)`.

### Same result in every engine

Core reads RFC 2822 dates without `Date`, and parsing at the edges of the date range gives the same result in V8, SpiderMonkey and WebKit. `startOf`, `endOf` and comparisons no longer hang where a time zone's offset changes by less than an hour.

### Moment.js plugins, ported to yuga

**moment-duration-format**

```diff
- moment.duration(5_400_000).format("h:mm");
+ yuga.duration(5_400_000).format("h:mm"); // "1:30"
```

**moment-parseformat**

```diff
- parseFormat("Thursday, February 6th, 2014 9:20pm");
+ yuga.parseFormat("Thursday, February 6th, 2014 9:20pm"); // "dddd, MMMM Do, YYYY h:mma"
```

**moment.parseZone**

```diff
- moment.parseZone("2024-05-15T10:00:00+05:30");
+ yuga.parseZone("2024-05-15T10:00:00+05:30");
```

**moment-hijri** and other calendar plugins

```diff
- moment("2024-05-15").format("iD iMMMM iYYYY");
+ yuga("2024-05-15").chronology("islamic-umalqura").format("D MMMM YYYY"); // "7 Dhuʻl-Qiʻdah 1445"
```

**moment-fquarter**, now a `shift` plugin for years, months, weeks and days that start elsewhere

```diff
- moment("2024-11-20").fquarter(10);                               // { quarter: 1, year: 2024, nextYear: 2025, … }
+ yuga.shifted("2024-11-20", { year: "10-01" }).quarter();         // 1, and .year() is 2025
```

**moment-business-days**

```diff
- moment("2024-05-17").businessAdd(1);
+ yuga("2024-05-17").businessAdd(1); // weekend days come from the locale
```

**moment-precise-range**

```diff
- moment.preciseDiff("2024-01-31", "2025-03-01");
+ yuga.preciseDiff("2024-01-31", "2025-03-01"); // "1 year 1 month 1 day"
```

**moment-round**

```diff
- moment("2024-05-15T10:07:30").round(15, "minutes");
+ yuga("2024-05-15T10:07:30").round(15, "minute");
```

**rrule**

```diff
- rrulestr("DTSTART:20240101T090000\nRRULE:FREQ=MONTHLY;COUNT=3;BYDAY=-1FR").all();
+ yuga.recurrence("DTSTART:20240101T090000\nRRULE:FREQ=MONTHLY;COUNT=3;BYDAY=-1FR").all();
```

Also new: Luxon-style intervals (`yuga.interval(start, end)`) that you can loop over by day, `duration.toLocaleString()` with `Intl.DurationFormat`, Moment.js's `isDST()`, and `numeric` for `relativeTime` and `humanize`:

```diff
- dayjs().subtract(1, "day").locale("fr").fromNow();                   // "il y a un jour"
+ yuga().subtract(1, "day").locale("fr").fromNow({ numeric: "auto" }); // "hier"
```

Durations, intervals and recurrence rules print readably in `console.log`, and extensions that cover the same ground give the same answer whatever order they're installed in.

### Types

Options with a fixed range catch a wrong literal at compile time, while any `number` still passes with no cast: duration `precision` and `trim`, recurrence's `byMonth`, `byHour`, `byMinute`, `bySecond` and weekdays, business-days' `workingDays`, shift's `month` and `week`, and a locale's `weekStart` and `yearStart`. A locale's `weekStart` or `yearStart` out of range at runtime now falls back to Sunday and 1.

```ts
yuga.duration(90_000).format("m:ss", 10); // type error: precision is 0 to 9
```

### Faster

Unit names, setting a field across an offset change, `isSame` by year or quarter, calendars and differences are faster.

<details>
<summary>Minor Changes (20)</summary>

- d5153c9: **Breaking:** `instance.add(duration)` and `instance.subtract(duration)` resolve the wall clock once, at the new date, the same as Temporal's `add`. The years, months, weeks and days move the date (the end of a month is still clamped once, after the years and the months). The wall clock is then read in the time zone at that date: a time the zone skips moves forward, and a repeated one is the earlier. The time is added last, as absolute time. Before, each part was added in turn, so a date on the way whose time a DST gap skipped moved the wall clock for every later part. For example, Santiago's 1971-01-30 00:00 plus 2 years, 8 months and 28 days was 1973-10-28 01:00, because 1973-09-30 00:00 was skipped; it is now 00:00. This differs from Day.js, which adds each part in turn. There is no option to keep the previous behavior.

  An interval built from a start and a duration (`yuga.interval({ start, duration })`, or a duration before an end), `splitBy` and the ISO 8601 `start/duration` form move by the duration the same way, so the interval ends where `start.add(duration)` does.

- 648f350: New `yugajs/extension/business-days` adds working days and holidays: `isBusinessDay()`, `isHoliday()`, `businessAdd(n)`, `businessSubtract(n)`, `nextBusinessDay()`, `prevBusinessDay()`, `businessDiff(other)`, `businessDaysIntoMonth()`, `monthBusinessDays()` and `monthBusinessWeeks()`, with the names of Moment.js's `moment-business-days`. Unlike the plugins of Moment.js and Day.js, the weekend isn't always Saturday and Sunday: it comes from the locale (`Intl.Locale#getWeekInfo()`, `he-IL` and `ar-SA` have Friday and Saturday). `yuga.extend(businessDays, { workingDays, holidays })` configures it, and so does a locale's `businessDays`. `holidays` are dates (sorted once, counted with a binary search) or a function of an instance, compared by calendar day in the instance's time zone. `businessAdd(250)` and `businessDiff` across years count whole weeks and the holidays in the range rather than a day at a time.
- 694edfc: The new `chronology` extension (`yugajs/extension/chronology`) puts instances in the calendars `Temporal` has, with no tables of its own: Persian, Islamic (`islamic-umalqura`, `islamic-civil`, `islamic-tbla`), Hebrew, Chinese, Dangi, Japanese, Buddhist, ROC, Coptic, Ethiopic and Indian. An instance has a calendar of its own, its chronology (`"iso8601"` by default, Temporal's ids), apart from its locale: `date.chronology("persian")` is the same moment in that calendar, `date.chronology()` names it (`calendar()` stays the calendar time of the `calendar` extension, both can be installed), and `locale("he")` changes the language and keeps the calendar. `yuga.chronology("persian")`, `yuga("…", { chronology: "persian" })` and a locale tag that names a calendar set it, for an instance, the global locale and the config: `locale("he-u-ca-hebrew")` is the language `"he"` in the Hebrew calendar. `yuga(input, { locale })` keeps the chronology of an instance it's given, otherwise the global one; a `chronology` in the config wins. The ids are a TypeScript union of `Intl`'s calendars and their aliases (`yuga.Chronology`), which an extension adds to through declaration merging (`yuga.Chronologies`); an unknown id is ignored, the chronology stays. In another calendar `year()`, `month()`, `date()`, `daysInMonth()` (and `dayOfYear()` and `isLeapYear()` with their extensions, installed in any order), the setters, `add`, `subtract`, `startOf`, `endOf`, `isSame` and `diff` by day, week, month, quarter and year, `format` and the parsing of `custom-parse-format` all use the calendar's years, months and dates, with `Temporal`'s leap months (months are 0-based, `monthCode()` gives `"M05L"` for Adar I). `MMM` and `MMMM` are `Intl`'s names in the calendar and the date's locale (including the forms used in `D MMMM`), `N` and `NNNN` the era and `yyyy` its year. The persian plugin's `format("jYYYY/jMM/jDD")` and the Islamic plugin's `iYYYY` tokens are the plain `YYYY/MM/DD` in such an instance. Instances in the ISO calendar don't change. Core got the hooks it needs, `yuga.$.calendar` (`id`, the global chronology, and `chronology`, `fields`, `fromWall`, `add`, `bounds`, `months`, `dayOfYear` and `inLeapYear`), a `chronology` option of the config, an instance's chronology in its own property `$k`, and `yuga.$.formatToken` returns the formatter it replaces and takes an `inDate` flag for the month names of templates with a day before the month.

  Migration:

  - `locale()` is the language only, without the calendar of its tag: `locale("he-u-ca-hebrew").locale()` is `"he"`, it was `"he-u-ca-hebrew"`. Other keys stay (`"de-u-nu-arab-ca-hebrew"` is `"de-u-nu-arab"`, `"de-u-ca-hebrew-x-foo"` is `"de-x-foo"`), and a `-u-ca` in the private use part isn't a calendar (`"de-x-u-ca-hebrew"` stays, the same as `Intl`). Read the calendar with `chronology()` of `yugajs/extension/chronology`; without it the calendar of a tag is ignored.
  - `Yuga.create(epoch, zone, locale, chronology?, temporal?)` takes the chronology before the Temporal date (it was `create(epoch, zone, localeName?, temporal?)`).

- a9861a9: The `duration-format` plugin (`yugajs/plugin/duration-format`) adds `duration.format(template?, precision?, settings?)`, moment-duration-format's templates. **Installing it replaces the `duration` plugin's `format` for every duration**: Day.js's tokens (`YYYY MM DD HH mm ss SSS`, `"YYYY-MM-DDTHH:mm:ss"` by default) become moment-duration-format's (`y M w d h m s S`), so `yuga.duration(30000).format("HH:mm:ss")` is `"30"` rather than `"00:00:30"`. Without the plugin `format` stays as it is. `yuga.duration(3661, "seconds").format("h [hrs], m [min]")` is `"1 hr, 1 min"`: it chooses the units to show, trims the empty ones, cuts the last one to `precision` decimals (`roundingMode` rounds it) and carries the rest into the units of the template (`format("m")` of 2 hours is `"120"`). The tokens are `y M w d h m s S` (repeated to pad), `[escaped text]`, `*` to stop trimming at a token and `__` / `_` for the unit's name in the duration's locale from `Intl.NumberFormat` (`"h __"` is `"1 hour"`, `"2 heures"`). The settings are `trim`, `stopTrim`, `largest`, `minValue`, `maxValue`, `useGrouping`, `usePlural`, `useLeftUnits`, `forceLength`, `precision`, `roundingMode` and `userLocale`, and a template can be a function. Without a template it picks one by the size of the duration (`"2:03:00"`, `"3 months, 9 days"`). Numbers are `Intl.NumberFormat`'s in the duration's locale (English for a locale `Intl` has no data for). The output is the same as moment-duration-format's for the same duration, except that a year and a month are 365 and 365 / 12 days (moment's are 365.2425 and 30.436875), `_` is `Intl`'s short unit name ("hr", not "hrs"), and where moment-duration-format is wrong: a padded number is not grouped (`"0015"`, not `"0,015"`), the decimals are cut or rounded exactly (4.35 hours with 2 decimals is `"4.35"`, not `"4.34"`), and the last unit is cut, not rounded (`"0:59"` for 59.6 seconds in `"m:ss"` with `trim: false`), `trim` looks at the value that is printed (50 minutes in `"h"` with `trim: "final"` is `"1"`, not `""`), milliseconds carry into seconds (`"2.000"`, not `"1.1,000"`), a setting that is `undefined` is not set, and every `__` and `_` of a text is replaced.
- 2289766: **Breaking:** `duration.format` (`yugajs/plugin/duration-format`) cuts the last unit by default, like `Intl.DurationFormat` and `Temporal.Duration#toString`, instead of rounding it: `yuga.duration(59_600).format("m:ss", { trim: false })` is `"0:59"` (it was `"1:00"`), and with `precision: 1` `"0:59.6"`. The new `roundingMode` setting takes Temporal's values: `"trunc"` (the default), `"floor"`, `"ceil"`, `"expand"`, `"halfTrunc"`, `"halfFloor"`, `"halfCeil"`, `"halfExpand"` (the old rounding) and `"halfEven"`, and a negative duration is rounded the way Temporal does (`"floor"` is toward -Infinity). A rounding up carries into the higher units (`3_599_600` ms in `"h:mm:ss"` with `"halfExpand"` is `"1:00:00"`). An unknown `roundingMode` is the default.

  **Breaking:** `precision` is an integer from 0 to 9, like `Intl.DurationFormat`'s `fractionalDigits`. A literal outside that range is a type error, while any `number` still type-checks (`yuga.DurationPrecision` is the 0 to 9 type). A negative one (it rounded the integer digits), one over 9, a fraction or `NaN` is the default, `0`. The `useSignificantDigits` setting is removed, and so is `trunc` (use `roundingMode: "trunc"`, now the default).

  `trim` is typed: a single word has to be a `yuga.DurationTrim` (`"large"`, `"small"`, `"both"`, `"mid"`, `"final"`, `"all"`), so a misspelling is a type error and the words autocomplete, while a combination of them (`"large mid"`, an array) and any `string` variable still type-check.

- 35aebd5: The new `duration-format` plugin (`yugajs/plugin/duration-format`, which installs `duration` too) adds `duration.toLocaleString(options?)`: the whole duration in words, every part, in the duration's locale with `Intl.DurationFormat`. `yuga.duration({ hours: 1, minutes: 30 }).toLocaleString({ style: "long" })` is `"1 hour, 30 minutes"`, `yuga.duration(5400000).toLocaleString({ style: "digital" })` is `"1:30:00"`, and a French duration is `"1 heure et 30 minutes"`, where `humanize` is one rounded unit ("2 hours"). The options are `Intl.DurationFormat`'s (`style`, the display of each unit, `fractionalDigits`), the parts are `toTemporal`'s (a number's balanced, an object's as given, weeks included), and parts `Intl` can't take (`{ days: 1.5 }`, parts of different signs) are balanced from the milliseconds. An invalid duration, or one too long for `Intl`, is the locale's `invalidDate`, and a custom locale `Intl` has no data for is English. Where `Intl.DurationFormat` is missing (before Node.js 23, Chrome 129, Safari 16.4 and Firefox 136) it throws a `TypeError` that says so. It's a plugin of its own so the `duration` plugin doesn't grow. `duration.toTemporal()` reads string parts as numbers: `yuga.duration({ hours: "1" }).toTemporal()` was `PT10H`.
- 3898ff9: Intervals of the `interval` plugin (`yugajs/plugin/interval`) are now iterable, by day: `for (const day of interval)`, `[...interval]` and `Array.from(interval)` give `iterate(1, "day")`, from the start up to the end without it, in the interval's time zone and locale. An invalid, empty or reversed interval gives none, and so does one of more than 100,000 days (the same limit as `splitBy` and `divideEqually`), checked before any day is made. Tools that check for iterables now walk an interval's days too, such as the deep equality of Vitest's and Jest's `toEqual`.
- 7455837: A new `interval` plugin, `yugajs/plugin/interval`: `yuga.interval(start, end)` is the time from a start up to an end, which contains its start but not its end, the same as Luxon's `Interval`. It's created from two parsables, any two of `{ start, end, duration }` or any ISO 8601 interval (`"2024-05-15T10:00Z/PT2H"`, `"PT2H/2024-05-15T12:00Z"`, and the shortened `"2024-05-15T10:00/12:00"`), and has Luxon's comparisons (`contains`, `overlaps`, `abuts`, `engulfs`, by unit too), set operations (`intersection`, `union`, `difference`, `yuga.interval.merge`, `yuga.interval.xor`), `count`, `splitBy`, `splitAt`, `divideEqually` and a lazy `iterate`. `splitBy(1, "month")` keeps month ends the same as `add`. `formatRange()` writes a range in the interval's locale and time zone with `Intl.DateTimeFormat#formatRange` ("May 15 – 17, 2024", "15–17 mai 2024"). It installs the `duration` plugin for its durations. Inspired by dayjs-plugin-time-interval (MIT).
- 3984c10: New `yugajs/extension/is-dst` extension: `isDST()` checks if an instance is in daylight saving time in its time zone, Moment.js's `isDST()`, which Day.js never had. An instance is in DST when its offset is ahead of the smaller of its zone's offsets in January and June of its year, so `yuga.tz("2024-07-01", "America/New_York").isDST()` is `true`, `Australia/Sydney` is in DST in January, and UTC, fixed offsets (`"+05:00"`) and invalid instances never are. Zones with negative DST in the tz database (`Europe/Dublin`) are in DST in summer, the same as Moment.js. The offsets of January and June are taken on the 15th and kept per time zone and year (at most 1000), so a later call is a lookup. It differs from Moment.js in two ways. Moment.js takes those offsets on the instance's own day, so in a year when a zone's offset changed in January or June the answers can differ for many dates of that year, not only the days around the change. And offsets are `utcOffset()`'s, rounded to 15 minutes the same as Day.js, so in the year a zone left its local mean time the new offset can round to the old one and isn't DST (`Africa/Nairobi` in 1908, which Moment.js says is).
- ed0cbca: **Breaking:** yugajs never throws, hangs or runs out of memory on bad input. Where it threw, it now returns a value: an invalid instance (or duration, interval or rule) for the methods that return one, `NaN` for numbers, `"Invalid Date"` for strings, `false` for predicates and `[]` or `null` for lists and searches.

  - `toTemporal()`, `toInstant()` and `toPlainDate()` are `null` for an invalid instance, and so is a duration's `toTemporal()` when Temporal can't hold it. `toISOString()` is `"Invalid Date"`.
  - `isValid()` is a type guard: on an instance it narrows to `yuga.Yuga.Valid`, whose `toTemporal()`, `toInstant()`, `toPlainDate()` and `toJSON()` aren't `null`, and on an interval or a rule to `Interval.Valid` and `Recurrence.Valid` (`toJSON()` a string, an interval's `start` and `end` valid).
  - An unknown time zone (`tz`, `yuga.tz`, `{ zone }`) is an invalid instance, `yuga.tz.setDefault` ignores it, and `chronology(id)`, `yuga.chronology(id)` and the config's `chronology` ignore an unknown calendar.
  - One rule for units everywhere: an unknown unit is an invalid instance, `NaN`, `false` or `[]` (`add(1, "foo")` added milliseconds, `isBetween` and interval's `count` used other units), a missing one is the method's default, and `"isoWeek"` is a week that starts on Monday. A unit is a string: an array or an object that reads as one (`["day"]`, Day.js reads its `String`) is unknown. The units an extension adds still work in `isBetween` and interval's `count`. A business-days config with a weekday that isn't an integer from 0 to 6 (`1.5`, `Infinity`) ignores it, and `businessAdd` with a holidays function over more than 100,000 days is invalid. relative-time's thresholds take any key the locale has words for (a locale's `ww` for weeks, `Intl`'s weeks), and a step's unknown unit makes the words invalid.
  - A locale that isn't one (`locale(1)`, `locale("x", {})`) keeps the current locale and registers nothing; `updateLocale` ignores an update that leaves no locale.
  - An API with no value to return gives `null`, never `undefined`: `yuga.$.unit(name)` for an unknown unit, `yuga.$.formatToken` when it replaced no token, `yuga.locale(name, undefined, true)` for an unknown locale, `localeData().longDateFormat(token)` for an unknown token and `yuga.updateLocale` for a locale that isn't loaded (Day.js returns `undefined`) were `undefined`. `=== undefined` checks of them need `== null`. The time zone `undefined` (the system's) and the hooks on `yuga.$` that answer `undefined` for "not handled" stay as they are.
  - Values that aren't numbers go through `yuga.$.number` (new): a bigint is its number, anything `Number` throws for is `NaN`.
  - Unbounded work is capped: interval `splitBy` and `divideEqually` make at most 100,000 parts, recurrence `between` returns at most `maxOccurrences` and its caps are at most twice their defaults, duration-format's precision is at most 100.
  - Interval's `formatRange` writes dates ICU can't write in the instance's calendar (Chinese ones past the year 80,000 in V8) in the Gregorian calendar, it threw.
  - `tz(zone, true)` keeps the instance's offset in a repeated hour (the earlier one was always picked).
  - `preciseDiff` counts back from the later date at the end of the range (it was invalid there), and its duration is in the instance's locale.
  - Recurrence moves an occurrence in a skipped hour forward by the gap (RFC 5545 §3.3.5), it was left out.

- 2e684cf: A new `parse-format` plugin, `yugajs/plugin/parse-format`: `yuga.parseFormat(text, options?)` guesses the format of a date string, moment-parseformat's `parseFormat` (`yuga.parseFormat("Thursday, February 6th, 2014 9:20pm")` is `"dddd, MMMM Do, YYYY h:mma"`). The format is made of core's tokens, so `yuga(text, format).format(format)` gives the text back with `yugajs/extension/custom-parse-format`. It reads the month, weekday and meridiem names of a locale (`options.locale`, the global one by default) and its ordinals, and takes the order of ambiguous numeric dates (`"03/04/2024"`) from `options.preferredOrder`, the locale's own by default (`Intl.DateTimeFormat#formatToParts`) instead of moment-parseformat's US order. Other words are literals in brackets, and `null` is returned when nothing in the string is date-like.
- d28e8d5: `yugajs/plugin/parse-zone` adds `yuga.parseZone(string, format?, locale?, strict?)`, Moment.js's `moment.parseZone`: the instance keeps the offset written in the string, in a fixed offset time zone (`yuga.parseZone("2024-01-01T10:00:00+05:00").format()` is `"2024-01-01T10:00:00+05:00"`), and is in UTC for `Z` and strings without an offset. It reads the `Z` and `ZZ` tokens of `custom-parse-format`, and with `iso` hour-only offsets (`+05`) and RFC 9557 annotations, whose named time zone it keeps. Core keeps the offset of the last string it parsed in `yuga.$.offset` (minutes east of UTC), so the plugin reads the string once.
- a36f65a: Durations, intervals and recurrence rules print readably in Node.js, Deno and Bun (`console.log`, `util.inspect`), the same as instances, instead of their internal fields: `Duration<PT1H30M>` (its `toISOString`), `Interval<2024-05-15T10:20:00.000-04:00/2024-05-16T10:20:00.000-04:00 America/New_York>` (its ends with their offsets, and its time zone) and a recurrence rule its RFC 5545 `toString`, on two lines:

  ```
  Recurrence<DTSTART;TZID=Europe/Paris:20240101T090000
  RRULE:FREQ=DAILY;COUNT=3>
  ```

  Invalid ones are `Duration<Invalid Duration>` (an infinite one too), `Interval<Invalid Interval>` and `Recurrence<Invalid Recurrence>`.

- 96517c9: New `yugajs/extension/precise-diff` extension: `preciseDiff(other, options?)` is the difference between two instances in several units at once, a duration of "1 year 2 months 3 days", which `diff` (one unit) and adding units up by hand (month ends, DST) get wrong. Temporal's `until` does the counting, so January 31 to March 1, 2025 is 1 month and 1 day. `options.largest` (`"year"` by default), `options.smallest` (`"millisecond"`) and `options.roundingMode` (Temporal's, `"trunc"`) pick the parts. It is signed like `diff`, calendar units are measured on the wall clock in the first instance's time zone and time units are exact. `preciseDiff(other, true)` is moment-precise-range-plugin's object (`{ years, months, days, hours, minutes, seconds, firstDateWasLater }`) and `yuga.preciseDiff(a, b)` its English string (`"1 year 2 months 3 days"`). The plugins count the days of the month before the later date and Temporal adds the months to the earlier date first, so they differ in 58 of 300,000 random pairs, always when the earlier day of the month is past the end of a month in between. The extension installs the `duration` plugin itself.
- bc81c15: A `recurrence` plugin, `yugajs/plugin/recurrence`: recurring dates from RFC 5545 rules (`RRULE`, `RDATE` and `EXDATE`). `yuga.recurrence(text)` reads iCalendar lines (`DTSTART;TZID=Europe/Paris:20240101T090000` and an `RRULE`), or a bare `RRULE` value with a start, and `yuga.recurrence(options, start)` takes the same parts as options (`freq`, `interval`, `count`, `until`, every `BY*` part, `weekStart`, `dates` and `except`). A rule's occurrences are instances in the time zone and locale of its start, through `next`, `previous`, `between`, `all`, `includes`, `count` and lazy iteration (`for (const date of rule)`), and `toString` writes the lines back. Rules expand in wall-clock time, so a weekly 09:00 rule stays at 09:00 across DST, dates that don't exist (February 30) are left out, and a time a DST change skips moves forward by the length of the gap (RFC 5545). A rule's `options` are normalized, `null` where unset, and read back as they are (`yuga.recurrence(rule.options)`). It is a new engine on the core's wall-clock arithmetic, tested against every example of the RFC and against rrule-temporal and rrule.js.
- bc0daf2: `relativeTime` and a duration's `humanize` take `numeric`, words or counts in every locale: `"always"` is `"1 minute ago"` (also in `en`), `"auto"` is `"a minute ago"` in `en` and `Intl`'s words elsewhere (`"yesterday"`, `"last month"`), and `"never"` drops the counts (`"minutes ago"`; `Intl` locales can't, they are `"auto"`). It is an option of `yuga.extend(relativeTime, { numeric })`, and of `fromNow`, `from`, `toNow` and `to`, which now take an options object (`{ withoutSuffix, numeric }`). Omitted, each locale keeps its wording. `humanize` takes `{ withSuffix, numeric, round }` too: `round: false` skips the thresholds and gives the largest whole unit (`"45 minutes"` rather than `"an hour"`), the same as Day.js's pull request 2973. The new `unitWords` gives the words of an exact count.
- 478c9d3: **Breaking:** `yugajs/extension/array-support` no longer exports `wallToEpoch`, use `yuga.$.fromWall(wall, timeZone)`, which reads a wall clock the same way as core (`wallToEpoch` was `NaN` for the first hours of the range of dates, `[-271821, 3, 19, 23]` in `America/New_York`). The extension exports `arraySupport` only.
- 0e7356a: Core reads RFC 2822 (and RFC 5322) dates without `Date`, so the result is the same in every engine. `yuga("Mon, 01 Jan 2024 10:00:00 Z")` was invalid in Safari (its `Date` doesn't read the zone `Z`), and V8 and Safari read a two-digit year or a wrong weekday their own way. The format is `[ddd, ]D MMM YYYY HH:mm[:ss] zone` with English names whatever the locale, folding whitespace, comments in parentheses, two-digit years (00-49 is 2000-2049, 50-99 is 1950-1999), and the zones `±hhmm`, `UT`, `GMT`, `Z`, the US names (`EST`, `EDT`, `CST`, `CDT`, `MST`, `MDT`, `PST`, `PDT`) and the military letters (read as `-0000`, unknown). A weekday that isn't the date's, or a date out of range, is invalid (`Date.prototype.toUTCString()` output round-trips). ISO 8601 parsing is unchanged. `yuga.parseZone` keeps the offset of an RFC 2822 string in every engine. The core grows by about 320 bytes of brotli.
- 12863f3: New `yugajs/extension/round` adds `round`, `floor` and `ceil` to a unit or to an increment of a unit: `yuga("2024-05-15T10:07:30").round(15, "minute")` is 10:15, `ceil(15, "minute")` is the next quarter hour, and `floor("day")` is `startOf("day")`. The methods are Day.js's `dayjs-plugin-round`'s and the arguments Moment.js's `moment-round`'s (`round(15, "minutes", "ceil")` works too), the results Temporal's `ZonedDateTime#round`'s: units shorter than a day round the wall clock in the instance's time zone across DST changes, and the increment must divide the next larger unit (15 minutes, 6 hours), anything else is a `RangeError`. Days, weeks, months, quarters and years round to the nearer start of the unit by elapsed time (a DST day is 23 or 25 hours long). Away from a transition it is plain arithmetic, about 6 times as fast as Temporal's `round`.
- 96d7cb6: New `yugajs/plugin/shift` for years, months, days and weeks that start somewhere other than the calendar's boundaries, and the unreleased `yugajs/extension/fiscal` it replaces is removed (it was never published).

  `yuga.shifted(input, shifts, options?)` creates an instance whose periods are shifted, `options` is the same as `yuga()`'s: `year: "08-01"` (the first day of the year, `"MM-DD"`), `month: 11` (the day a month starts on), `day: "06:00"` (the time a day starts at) and `week: 1` (the weekday a week starts on, the locale's by default). Every shift is optional.

  ```ts
  import { yuga } from "yugajs";
  import { shift } from "yugajs/plugin/shift";

  yuga.plug(shift);

  const day = yuga.shifted("2024-08-12", { year: "08-01", month: 11 });

  day.year(); // 2025, a year is named after the calendar year it ends in
  day.month(); // 0, the position in the shifted year
  day.date(); // 2, counted from August 11th
  day.format("MMMM"); // "August", names stay real
  day.startOf("year").toISOString(); // "2024-08-11T00:00:00.000Z"
  day.unshift().year(); // 2024, a normal instance at the same moment
  ```

  A shifted instance has the same API as any instance, every unit-based method uses the shifted periods (getters and setters, `startOf`, `endOf`, `add`, `subtract`, `diff`, the comparisons with a unit, the numeric `format` tokens, `week()`, `dayOfYear()`, `isLeapYear()`), and it keeps its shifts through `tz`, `utc` and `locale`. The input, `toISOString()`, `valueOf()`, `toDate()` and the Temporal methods are the real moment. A shifted instance in a non-ISO calendar, and invalid shifts (`year: "02-30"`, `month: 32`, `day: "25:00"`), are an invalid instance. Common shifts are plain objects: the UK tax year is `{ year: "04-06" }` (months from the 6th to the 5th), the US federal fiscal year `{ year: "10-01" }`.

  Migrating from `fiscal` (`startMonth: 9` is `year: "10-01"`, a 0-indexed month of the year becomes its `"MM-01"`), with `fiscal = yuga.shifted(date, { year: "10-01" })`:

  | `fiscal`                                                     | `shift`                                                                                                  |
  | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
  | `yuga.extend(fiscal, { startMonth: 9 })`                     | `yuga.plug(shift)`, and `{ year: "10-01" }` where the instance is created                                |
  | `date.fiscalYear()`                                          | `fiscal.year()`                                                                                          |
  | `date.fiscalYear(2026)`                                      | `fiscal.year(2026)`                                                                                      |
  | `date.fiscalQuarter()`                                       | `fiscal.quarter()`                                                                                       |
  | `date.fiscalQuarter(3)`                                      | `fiscal.quarter(3)`                                                                                      |
  | `date.fquarter().quarter`                                    | `fiscal.quarter()`                                                                                       |
  | `date.fquarter().year`                                       | `fiscal.startOf("year").unshift().year()`, the calendar year the fiscal year starts in                   |
  | `date.fquarter().nextYear`                                   | `fiscal.year()`, the calendar year it ends in                                                            |
  | `date.fquarter().start` and `.end`                           | `fiscal.startOf("quarter")` and `fiscal.endOf("quarter")`, `.unshift().format("YYYY-MM-DD")`             |
  | `date.startOf("fiscalYear")` and `endOf`                     | `fiscal.startOf("year")` and `endOf("year")`                                                             |
  | `date.startOf("fiscalQuarter")` and `endOf`                  | `fiscal.startOf("quarter")` and `endOf("quarter")`                                                       |
  | `date.add(1, "fiscalYear")` and `subtract`                   | `fiscal.add(1, "year")` and `subtract`                                                                   |
  | `date.add(1, "fiscalQuarter")` and `subtract`                | `fiscal.add(1, "quarter")` and `subtract`                                                                |
  | `date.diff(other, "fiscalYear")` and `"fiscalQuarter"`       | `fiscal.diff(other, "year")` and `"quarter"`                                                             |
  | `date.isSame(other, "fiscalYear")` and the other comparisons | `fiscal.isSame(other, "year")`, the same for `isBefore`, `isAfter`, `isSameOrBefore` and `isSameOrAfter` |
  | `date.format("[FY]FY FQ")`                                   | `fiscal.format("[FY]YYYY Q")`                                                                            |
  | `yearNamedBy: "end"` (the default)                           | the default, a year is named after the calendar year it ends in                                          |
  | `yearNamedBy: "start"`                                       | `fiscal.startOf("year").unshift().year()`                                                                |
  | a locale's `fiscalStartMonth`                                | the `year` shift of each `yuga.shifted(date, { year }, { locale })`                                      |

  Differences: `fiscal` was installed globally and read the start month of the instance's locale, a shifted instance carries its shifts, so `date.unshift()` is the normal instance back and the `FY` and `FQ` tokens are `YYYY` and `Q` of a shifted instance. `fquarter()` is an object of calendar values, `shifted` gives instances to read them from. A shifted instance's units are its own (`startOf("year")` is the fiscal year's start), where `fiscal` kept `"year"` as the calendar's.

  Notes on the shifts: `month` defaults to the day of the `year` shift, so the year is always whole months (`{ year: "04-06" }` has months from the 6th to the 5th, `{ year: "08-01", month: 11 }` starts the year on the first month start on or after it, August 11th). A month shorter than `month` starts on its last day. A `day` start that the time zone skips (a gap of a DST change) starts the day at the first moment after it. The ISO weeks (`W`, `isoWeek()`) stay the ISO weeks of the shifted day, `week()` and the `w` tokens are the weeks of the `week` shift. With `exact: true`, `diff` counts the calendar's periods (`unshift().diff`). `yugajs/extension/chronology` and `yugajs/extension/weeks` can be installed in any order with it, though `weeks` (the shifted `w` and `ww`) and `chronology` (its `chronology(id)` and `locale` methods) have to be installed before it for the shifted instances to use them.

  A literal `month` out of 1 to 31 (`yuga.DayOfMonth`) or `week` out of 0 to 6 (`yuga.Weekday`) is a type error, any `number` still type-checks, and an invalid shift is an invalid instance.

</details>

<details>
<summary>Patch Changes (35)</summary>

- 6f5f63f: Faster calendars and differences, with the same results as `Temporal` in V8 and SpiderMonkey. WebKit's `Temporal` differs from them in some calendars (the Hebrew years on Linux, the Islamic and Persian years before 1, dates far from now), and the extension follows the other engines there rather than WebKit. The `chronology` extension computes the Japanese, Buddhist, ROC, Coptic, Ethiopic, Islamic (`islamic-civil`, `islamic-tbla`), Persian (to the year 1501), Indian and Hebrew calendars with their own arithmetic instead of building a `Temporal` date for every instance, setter, `add`, `startOf`, `endOf`, `diff`, `daysInMonth`, `dayOfYear`, `isLeapYear` and `monthCode`, and reads month names from lists built once per locale and calendar. The Chinese, Dangi and `islamic-umalqura` calendars still use `Temporal`. Core adds days and weeks to the ISO date in every calendar, `diff(…, unit, true)` by day, week, month, quarter and year is computed rather than asked of `Temporal` (which is still used past the range of safe integers), `preciseDiff` computes its duration when nothing is rounded, the `iso` extension reads week and ordinal dates without `Temporal`, and the `interval` plugin keeps the formatters of `formatRange` for the options it was given.
- 94ebd55: fix: the cache of time zone ids keeps at most 1000 of them. It was keyed by the time zone as written and `Temporal` reads any casing, so time zones from user input (`"aSiA/tOkYo"`) grew it without end: 200,000 spellings of one time zone kept about 8 MB. When it's full every id is dropped, the same as the caches of templates and formatters.
- bd73fc0: `set` on a date in another calendar (`yugajs/extension/chronology`) keeps the offset of the instance in a repeated hour of a DST fall back, as it does in the ISO calendar: `set("year", …)`, `set("month", …)` and `set("hour", 1.5)` on the second 01:30 gave the first one, because the offset was read from the calendar's date rather than the ISO one.
- 4cb9c09: Dates in another calendar (`yugajs/extension/chronology`) in the system's time zone keep their UTC offset and ISO week: the ISO date was written over the offset (`+00:30` instead of `-04:00`). RFC 2822 strings, and other strings that aren't ISO 8601, are parsed faster: no copy of the string unless it has a comment, and no `Date` to check the date. `diff` doesn't copy an instance in another locale when neither is in another calendar.
- 7d176ab: perf(chronology): Chinese and Dangi dates are fast in WebKit. Its Temporal reads a Chinese date's `month` in up to 340 µs and its `year` in up to 160 µs, so each instance took 45 µs around 2024 and 700 µs far from it to create or format, and `startOf`/`endOf` of a month 7 ms. A year's months are now read once from `day`, `dayOfYear` and `daysInYear` and kept: creating, formatting, `set` and `startOf`/`endOf` of a month, quarter or year are a lookup (a 42-day month grid in 2100 takes 0.2 ms rather than 5.2). The dates are Temporal's in every engine; where WebKit's months aren't 29 or 30 days (far from now, and a day 0 such as 2057-09-28), the year is still read from Temporal.
- 36835de: `yugajs/extension/chronology` names the 13th month of the Coptic and Ethiopic years: `MMMM` of September 7, 2023 in the Coptic calendar is now `"Nasie"`, it was `"Tout"` (the name of the next year's first month). And Umm al-Qura's years outside its table (before 1300 and after 1601) are computed with the civil rules, the same dates as Temporal's: WebKit on Linux took 50 ms a date near the end of the range, where it counts the years one at a time.
- 245f839: fix(chronology): adding months to a Chinese or Dangi date no longer takes time that grows with the months. `add(1_000_000, "month")` took 4 ms in V8 and 7 ms in Firefox, and `diff(…, "month")`, `diff(…, "year", true)`, `from`, `fromNow` and `toNow` across the range of dates about 60 ms in V8 and 100 ms in Firefox, in Temporal's `add`. A Chinese month starts on a new moon: the month so many months on is found from the mean synodic month and read off one Temporal date, with the same results as Temporal's `add` (leap months count, the date is clamped to the end of the month). The months of the Umm al-Qura years in its table and of the Persian years after 1501 are built from their fields rather than added one by one. WebKit, whose Chinese months are ISO's past about 10,000 years, keeps Temporal's `add`.
- c0118cf: `yugajs/extension/custom-parse-format` reads a string that doesn't match its format in linear time: a name (`dddd`, `ddd`, `dd`, `A`, `a`) reads at most 5 words, and a word of a name (`MMMM` and `MMM` too) at most 64 UTF-16 code units. The longest names of `Intl` and Day.js are 3 words and 24 units, but a registered locale with longer names no longer parses them. Unbounded, `"dddd A H"` took 160 ms for 8000 words that didn't match (quadratic) and `"dddd A dd H"` 425 ms for 800 (cubic), they now take under a millisecond at any length. Text after a format that ends with a name is ignored, the same as after other tokens and as Day.js: `"2024-05-15 10:00 AM UTC"` in `"YYYY-MM-DD hh:mm A"` and `"2024-05-13 Monday morning"` in `"YYYY-MM-DD dddd"` were invalid.
- 22aba71: fix(custom-parse-format): the `a` token reads the lowercase meridiem the locale's own `meridiem` writes (`meridiem(hour, 0, true)`), and `A` the uppercase one (`meridiem(hour, 0, false)`), as Day.js does. A locale whose two cases are different words (`"5 eve"` with `h a`, which `format` writes) now parses, with the hour 17, rather than being invalid. The built-in locales are the same.
- 6b866ac: fix(diff): an exact day diff (`diff(…, "d", { exact: true })`) is finite when a day back falls in a day the zone skips (Pacific/Apia, 2011-12-30), rather than `Infinity`: the day is measured on the other side (1 ms apart is `0`, `-1.1574074074074074e-8` as a float), and an exact float day diff across a wall time the zone skips (2024-03-10T02:00 in New York) divides the leftover by a 24-hour day, not 23 (`-1095.0000000810185`, not `-1095.0000000845412`).
- 1603ae6: `instance.add(duration)` and `instance.subtract(duration)` clamp the end of a month once, after the years and the months, as Temporal does. February 29, 1976 minus 5 years and 1 month is now January 29, 1971, not January 28, and February 29, 2020 plus 1 year and 1 month is March 29, 2021. Day.js clamps after each of the two, so it differs for a day past the 28th.
- bb66e5d: `duration.format(template)` reads a template in linear time: an unclosed `[` used to scan to the end of the template from each `[` (`"[a".repeat(50000)` took a second, and a template ten times as long almost two minutes), and so did trimming a long run of separators. A literal in brackets is up to 256 characters, the same bound as `format`'s; a longer one is read as tokens, as `format` does. Literals keep moment-duration-format's reading otherwise (`"[]]"` is `"]"`). In `yugajs/extension/relative-time`, `numeric: "never"` drops the `%d` of a locale's strings in linear time. `duration.format` also keeps a template's line terminators (`"h\nmm"` was `"130"`, a `\n` can be in a literal).
- ac4f86e: `duration.format(template)` reads a run of text in a template in one piece instead of one character at a time, together with the `[`s that can't start a literal and the `*`s before no token. A template of a million characters took 65 ms of text, 85 ms of `*` and 370 ms of `[` (each `[` looked up to 256 characters ahead for a `]`). It now takes about 1 ms for any of them, and a small template that isn't cached is about 10% faster. Templates are read the same as before.
- 22aba71: fix(duration): `humanize` reads a `relativeTime` threshold's unit in any spelling (`"days"`, `"d"`, `"weeks"`, `"w"`), like `from` and `fromNow` do, rather than giving Invalid Date for any but the long singular name.
- afaff90: Extensions that meet now agree, whatever order they're installed in:

  - In another calendar (`chronology`), what works on ISO dates reads the ISO date rather than the calendar's year, month and date: `isBusinessDay()` and the other methods of `business-days` (a Hebrew Monday is a working day), `isToday()`, `isTomorrow()` and `isYesterday()`, the day buckets of `calendar()`, `BBBB` and `BB` of `buddhist-era` (`chronology("buddhist").format("BBBB")` of 2024 was 3110, it is 2567), the current year, month and date `object-support` fills in (they were the calendar's, read as ISO), and `gggg` / `GGGG` of `advanced-format`, which are now the same as `weekYear()` and `isoWeekYear()` (the Buddhist 2027-01-01 is in the ISO week year 2026, not 2569). Parsing `w` and `ww` of `weeks` in another calendar finds the week of the parsed date's ISO date (`"1403 10"` with `YYYY w` in the Persian calendar is in week 10), it read the calendar's date as ISO.
  - `dayOfYear()` and `isLeapYear()` are the calendar's with `day-of-year` and `is-leap-year` installed before or after `chronology`, through the new `dayOfYear` and `inLeapYear` hooks of `yuga.$.calendar`.
  - `calendar()` of the `calendar` extension counts the days of the years 0-99 as written: `"0099-12-31"` is "Yesterday" from `"0100-01-01"`, it was a date.
  - `array-support` and `object-support` read a wall clock with `yuga.$.fromWall`, the same as core: the first hours of the range of dates (`[-271821, 3, 19, 23]` in `America/New_York`) were invalid.
  - `yuga.$.intlName(name, constructor?)` is the locale name every extension and plugin gives `Intl`: the name when the `Intl` constructor (`Intl.DateTimeFormat` by default, `Intl.DurationFormat` for `toLocaleString`…) has data for it, otherwise `"en"`. A custom locale (`"custom"`, or a malformed `"x_y"`) is now English in `interval`'s `formatRange`, `relative-time`, `calendar`, `localized-format` and `parse-format` too, where `Intl` used the host's locale (`formatRange` on a French host was French, `toLocaleString` of a duration English), the month names and eras of `chronology` no longer throw for a malformed name, and `business-days` reads the weekend of a custom locale as `en`'s. `en` in another calendar (`locale("en").chronology("hebrew")`) keeps Day.js's English in `relative-time` and `calendar()`.
  - `weeks`, `localized-format` and `parse-format` read locales with `yuga.$.localeOf`, and `recurrence` uses `yuga.$.daysInMonth`.

- dd90b5d: Faster `get(unit)`, `set(unit, value)` and every method that takes a unit: the table of unit spellings has fast properties in V8, a known unit (`"hour"`, `"hours"`, `"h"`) is read like a field rather than looked up in a hash table.
- 22aba71: fix(format): a format token with a name of 32,767 characters or more no longer makes every later `format()` throw. V8 compiles a regex on its first use, so `formatToken` now runs the new one once inside its `try`, and a name too long for a regex returns `null` and leaves the tokens as they were.
- 22aba71: fix(interval): a part of `yuga.interval.xor` takes the time zone and locale of the interval it starts with, not those of one that has just ended (two overlapping intervals in different zones gave the second part the first's zone). An ISO interval string with an RFC 9557 annotation (`2024-05-15T10:00:00+09:00[Japan]/12:00`, `.../12:00+09:00[Japan]`, `[Europe/Paris]/[Europe/Paris]`, which needs the `iso` extension) is read correctly: a short end takes the start's offset, the offset goes before the end's annotation, and a `/` inside an annotation does not split the interval.
- 6e93311: Locales built from `Intl` named months in their default calendar, so `fa`, `fa-AF`, `ps` and `ckb-IR` (Persian) gave "دی" for January, and their localized templates (`LL`) and parsed date order used it too; names, templates and order now use the Gregorian calendar. Japanese months lost their "月" ("5" rather than "5月"), also with `chronology`: a standalone month keeps what follows its name (Dzongkha's prefix isn't repeated). `customParseFormat` reads month names that start with a digit (`yuga("5月", "MMMM", "ja")`). Limit: month names of another calendar (`fa` in the Persian chronology, "اسفند") aren't parsed, use numbers.
- f6fa7fa: Types only: a literal out of range is a type error where a number has a range, while any `number` (a variable, a computed value) still type-checks. `yuga.recurrence(options)` and `recurrence.with(options)` check `byMonth` (1 to 12), `byHour` (0 to 23), `byMinute` and `bySecond` (0 to 59), and the `weekday` of a `byDay` object (a `yuga.Weekday`, 0 is Sunday), with `yuga.RecurrenceMonth`, `yuga.RecurrenceHour`, `yuga.RecurrenceSixty` and `yuga.RecurrenceRanged`. `yuga.RecurrenceOptions` and `yuga.RecurrenceDay` take type parameters for those, `number` by default. `BusinessDaysConfig<yuga.Weekday>` (`yugajs/extension/business-days`) types `workingDays` as weekdays; `yuga.extend(businessDays, config)` and `locale.businessDays` still take any number, and a value out of range is still ignored at runtime.
- 21de575: A locale's `weekStart` out of 0 to 6, and its `yearStart` out of 1 to 7, is the default (Sunday, and 1) instead of weeks that start on no day or are numbered wrong: only an integer in range is kept, a fraction, `NaN`, a string or any other value isn't. `yuga.Weekday` (0 is Sunday to 6) is the type of `weekStart`, and `yuga.locale(locale)` (the global function and an instance's) reports a literal `weekStart` or `yearStart` out of range as a type error (`yuga.LocaleInput`), a `number` still passes.
- 81b66e2: `diff(…, "month")`, `"quarter"` and `"year"` no longer return `NaN` between a date at an end of the range of dates and another valid date, in every calendar. The month anchor next to the end could fall past the range: in the Chinese and Dangi calendars, `yuga(-8.64e15).chronology("chinese").diff(yuga(), "month")` was `NaN` whenever today was the 17th day of a lunar month or later (the range starts on the 17th of a month), and from the end of the range on the 29th or 30th. Now the whole months are exact (Temporal's) and the fraction of the month past the range is measured over the month next to it. Dates inside the range give the same numbers as before.
- 6b1b78e: Parsing is the same in every engine and in range. An expanded year with an offset that moves it out of the range of `Date` (`+275760-09-13T00:00:00-01:00`) is invalid instead of a valid instance with an out-of-range time. A fraction of more than 3 digits in a string in UTC or with an offset is truncated to the milliseconds (WebKit rounded it), and a nonexistent day in such a string (`2024-02-30T00:00:00Z`) overflows to the next month like the local form and like V8 and Firefox, instead of being invalid in WebKit.
- 22aba71: fix(parse-format): a number after an explicit time (`10:20 30`, `9.20 00`) is the next clock field not yet placed (`ss`), or stays text when the hour, minute and second are all placed, rather than another hour, so the format parses the text back to the same date and time. A `preferredOrder` other than `"MDY"`, `"DMY"` or `"YMD"` is ignored, as if there was none, rather than its letters being used as tokens.
- 8cb08c8: perf(recurrence): a rule with `bySetPos` reads each period from either end only as far as its positions, and converts only the dates it picks (and the ones within 3 days of a transition of the time zone), rather than building an instance for every date of the period: `FREQ=YEARLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=10000` takes about 24 ms rather than 375 ms in V8, and `FREQ=MONTHLY` with `COUNT=100000` about 92 ms rather than 390 ms. The occurrences are the same. A rule with `byMonth` checks the month first, so a rule that never matches reaches the safety caps 15 to 25% sooner in V8. `yuga.$.offsetWindow(epoch, zone)` gives plugins core's cached offset of an epoch and the transitions around it.
- cb29aa3: perf(recurrence): a rule no day matches (`FREQ=SECONDLY;BYMONTH=2;BYMONTHDAY=30`, `BYMONTH=4;BYMONTHDAY=31`, `BYYEARDAY=1;BYMONTHDAY=2`) ends every query at once, rather than searching to its safety caps (a million days for each query of a secondly rule). It is read once, when the rule is made: none of the days from its start to `until`, or of a 400-year cycle of the calendar (after which the calendar and the weekdays repeat), matches its date parts. Its `count()` is 0 (with the start of `includeStart` and `dates`), not `Infinity`. The date parts of the last 100 such rules (and the days read, for one that ends with `until`) are kept, so a copy (`with`, `tz`, `locale`) isn't read again (about 0.003 ms rather than 4 ms). The occurrences are the same, none (and the start of `includeStart` and `dates`, as before).
- c21843d: Setting a wall-clock field across a change of offset in a time zone is about 7 times as fast: `yuga.tz("2024-03-31 01:50", "Europe/Berlin").hour(2)`, `set("minute", 70)`, `round("hour")` and the other setters, `startOf` and `add` of days near a DST change, and parsing a wall clock close to one. The new wall clock is resolved with the cached offsets on either side of the transition rather than with Temporal, which is now only used for two transitions within a day of each other and at the ends of the range of dates. The results are the same: the instance's offset when it's still valid, a skipped time moved forward by the gap, and the earlier offset of a repeated time otherwise.
- 92dda88: Faster `preciseDiff` (about 3 times faster by default), `diff(…, "day", true)`, and Hebrew `daysInMonth`, `isLeapYear`, `startOf("month")` and `add(…, "month")`, with the same results. Mixed-case and alias ids (`chronology("PERSIAN")`, `"islamicc"`) are normalized once rather than on every call. `yuga.$` has `isoWallOf` (the wall clock of an instance with its ISO date, in any calendar) and `daysInMonth` (the days in an ISO month) for extensions. The core is 14 bytes smaller (brotli), `chronology` 29 and `precise-diff` 20.
- 319abbe: The core is about 60 bytes smaller (brotli), and `isSame(date, "year" | "quarter")` is about 4 times faster: it compares the year (and quarter) of the date in the instance's time zone rather than building the bounds of the unit. In the system's time zone, a wall clock away from any transition resolves through the cached offsets rather than `Date`'s local constructor, which speeds up `startOf("year")`, `add(1, "month")` and `set` there. `daysInMonth` and the time of the day are computed in one place.
- 22aba71: Fix a stale system time zone after a runtime change of `TZ`: wall clocks that the new zone repeats are read at the earlier epoch, and `interval.formatRange()` formats in the new zone.
- 22aba71: fix(locale-data): `yuga.updateLocale` on a frozen locale, or one with properties that can't be redefined, returns the updated locale rather than throwing `TypeError: Cannot redefine property`. The copy it makes of the locale is configurable, as are the properties it sets.
- 5ac0c8f: `yuga.utc` accepts a list of formats in its types, the same as `yuga` and as it already did at runtime: `yuga.utc("15/05/2024", ["DD/MM/YYYY", "YYYY-MM-DD"])`.
- 79e686e: `startOf`, `endOf` and the comparisons by an hour, a minute or a second no longer hang when a transition skips the start of the next unit: `yuga.tz(Date.parse("1944-04-01T07:00:00.123Z"), "America/Creston").endOf("hour")` (Creston jumped from 00:01 to 01:01) never returned, and is now `01:59:59.999-06:00`.
- 6d8875c: The hours, minutes and seconds next to a transition that doesn't move the clock by a whole unit (Lord Howe's 30 minutes, the offsets in seconds before standard time) are consistent: `startOf` and `endOf` contain the instance, the end of a unit is just before the start of the next one, and the start and end of a unit's own bounds are the same bounds.

  - A unit whose start is skipped starts at the transition, the same as a day whose midnight is skipped. It started at the skipped start moved forward by the whole gap, sometimes after the instance: Africa/Abidjan went from 00:00:00 to 00:16:08 on 1912-01-01, and `startOf("minute")` of 00:16:30 was 00:32:08, now 00:16:08.
  - A unit ends at a transition where the wall clock's unit changes: America/Creston's hour of 00:00 on 1944-04-01 ends at its jump from 00:01 to 01:01, not at 02:00, and the minute before Africa/Algiers went back from 00:00:00 to 23:57:09 in 1891 ends there.

- 6a6d7d6: `week()` caches the ISO week of an instance on its first read, in an own property `$w` next to the other caches (`$d`, `$c`). `Object.keys` of an instance is now `$e`, `$z`, `$l`, `$k`, `$d`, `$c` and `$w`. Like those caches, it is filled lazily, so two instances of the same moment can differ in deep equality (`toEqual`, `_.isEqual`) when the week of only one of them was read; compare them with `isSame` or `valueOf`.

</details>

## 0.3.0

<details>
<summary>Minor Changes (5)</summary>

- e2837fc: `yuga.$.hook(name, wrap)` adds a hook on top of the one already set, so several extensions can share `parseString`, `zoneOf`, `preparse`, `postformat` and `parseFormat`: `wrap` gets the previous hook and returns the new one. `parseString` and `zoneOf` fall back to the previous hook when they have no answer, the others transform its output. `iso`, `pre-parse-post-format` and `localized-format` set theirs with it, so an extension of yours that reads other strings no longer turns `yuga("2024-W20-3")` invalid (or the other way around). Assigning a hook directly still replaces it.
- 8f0e6d7: `$months` and `$monthsShort` are part of `yuga.Locale`: the month names used inside a date (`D MMMM`, Russian's genitive "мая" next to the standalone "май"), which `Intl` locales already had and a custom locale can now supply with types.
- 9b0cc36: `yuga.$.cascade` is removed. It was never a hook an extension could use: it had to write an instance's internal field cache, which the public types don't expose, nothing overrode it, and its documentation was wrong. Instances compute their unit fields themselves on the first read, as before.
- b8b110a: Removed `yuga.$.short`, the unit lookup table no extension used: it was typed as 30 fixed keys but gained mixed-case spellings at runtime. Use `yuga.$.unit(name)` instead (`yuga.$.short.hours` is `yuga.$.unit("hours")`).
- 84d6340: Extensions and plugins are given both targets: an extension is called with `(config, yugaClass, factory)` and a plugin with `(config, factory, yugaClass)`, and `yuga.YugaClass` is typed with its `prototype` and the static `create(epoch, zone, localeName?, temporal?)`. An extension can create instances and reach core's hooks from its arguments, without importing `Yuga` or `yuga` from `yugajs` (`is-today` does).

</details>

<details>
<summary>Patch Changes (12)</summary>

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

</details>

## 0.2.3

<details>
<summary>Patch Changes (1)</summary>

- c55caea: `YY` keeps the sign of a negative year, the same as Moment.js: the year -1 is `-01`, it was `01` (which reads as 2001). A year ending in 00 is still `00`.

</details>

## 0.2.2

<details>
<summary>Patch Changes (4)</summary>

- 635da83: Faster invalid strings: a string without a digit skips `Date.parse`, which reads no date without one in any engine, and a string with an offset that `Date` can't read is no longer parsed twice.
- 6b06f06: Faster unit fields in UTC and named time zones: the first read of an instance's year, month, day or time computes them with integer arithmetic instead of a `Date` and its eight getters, about twice as fast. Core is smaller (7.12 kB to 6.96 kB brotli), and the built-in `en` locale's month and weekday names are built from `Intl` on first use, the same as every other locale's.
- decc4e5: Faster `week()` and the `W`/`WW` format tokens' ISO week: the date's fields are read once instead of through four getters. `week()`, `quarter()` and `daysInMonth()` use integer arithmetic only, and `utcOffset()` without arguments is small enough to inline, which matters most on x86 CPUs.
- dd2f1d6: Faster `set` and `add` of short units in the system time zone (`millisecond(5)`, `hour(5)`, `add(1, "day")`, `startOf("day")`…): the offset is checked against `Date` once instead of twice for the same epoch.

</details>

## 0.2.1

<details>
<summary>Patch Changes (2)</summary>

- 782a9d3: Declare `"sideEffects": false`, so bundlers drop an extension or plugin an app imports without using (importing only defines it, `yuga.extend` and `yuga.plug` install it). `constructor.name` of an instance reads `Yuga` (and a duration's `Duration`) in the minified bundle instead of a letter that changed with every build.
- 3b06f8c: Ship the types that core's declarations augment to apps. `dist/index.d.ts` didn't load `dist/declarations` (or `yuga.Extension` and `yuga.Plugin`), so in an app `yuga.Locale` had none of its fields and a custom locale didn't type-check.

  An instance can be typed as `Yuga` (`const day: Yuga = yuga()`, like Day.js's `Dayjs`): the class no longer declares a private `$d`, which made `yuga()`'s result not assignable to it.

  `yuga.plug(localeData)` now loads the `LocaleData` type (`yuga.localeData()` returned an unresolved `LocaleData`), and `yuga.extend(extension, config)` rejects a config for an extension that takes none, as `yuga.plug` does.

</details>

## 0.2.0

<details>
<summary>Minor Changes (23)</summary>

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

</details>

<details>
<summary>Patch Changes (18)</summary>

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

</details>

## 0.1.0

<details>
<summary>Minor Changes (1)</summary>

- 68d4952: Move to Temporal and reach Day.js core parity: parsing (ISO 8601, loose strings, custom formats), get/set, manipulation, queries, `diff`, formatting in any `Intl` locale, time zones and Temporal conversions, in 6.15 kB brotli. Needs native `Temporal` (Node.js 26+) or `temporal-polyfill`.

</details>

<details>
<summary>Patch Changes (1)</summary>

- 3ee1481: Parse locale meridiems with `A` / `a`: `Intl` locales' words (`ДП`, `午後`, `a. m.`) now read back instead of making the date invalid. Meridiems are matched case-insensitively against the locale's own words, and other words are invalid.

</details>
