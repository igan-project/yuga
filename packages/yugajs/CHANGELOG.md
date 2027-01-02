# yugajs

## 0.6.0

### Minor Changes

<details>
<summary>35 changes</summary>

- 366095b: Date packs (`yugajs/locale/date/<tag>`) now also fix `toLocaleString` with the `locales` addon, where Chromium, Firefox or Safari write a date differently from Node.js, and `formatRange` matches Node.js in more cases, thin spaces and `hourCycle` `h11` and `h24` included. A pack is for its own region: `fr`'s pack leaves `fr-CA` to the engine, so load that region's pack. Options a pack has no pattern for, and some languages (`ku-Latn-IQ`, `ps`, `sd` and `gd` among them), are still written by the engine. With the `ar-SA` pack, dates and ranges are Gregorian in every engine, Safari too, unless a calendar was chosen.
- 366095b: **Breaking:** the range packs are now date packs, one per language: `yugajs/locale/range/*` is `yugajs/locale/date/*` and the type `yuga.RangePack` is `yuga.DatePack`. Change `import de from "yugajs/locale/range/de"` to `import de from "yugajs/locale/date/de"`.
- ae29b72: **Breaking:** `defineAddon` takes one object instead of a function and a list of addons. There is no alias for the old form, so every addon made with `defineAddon` has to change.

  ```ts
  // Before
  export const shifts = defineAddon<undefined, "shifts" | "diff">(
    (config, Class, yuga) => {
      // …
    },
    [diff]
  );

  // After
  export const shifts = defineAddon<undefined, "shifts" | "diff">({
    id: "shifts",
    requires: [diff],
    install({ config, Class, yuga }) {
      // …
    },
    when: {
      interval({ yuga }) {
        // runs when `interval` is in the factory too
      },
    },
  });
  ```

  - `id` is required: other addons ask for it in their `when`. Two addons of one factory with the same id give a warning during development.
  - `requires` was the second argument, and `addon.dependencies` is now `addon.requires`. It is optional, as is `when`.
  - An addon is an object: to install it by hand, call `addon.install({ config, Class, yuga })`.
  - A part of `when` runs once for each factory that has both addons, in any order, with the types of a factory with both.

- f2e1dd0: A new addon, `yugajs/addons/disambiguation`, chooses what happens to a clock time that a time zone skips or repeats, with `Temporal`'s choices: `yuga(text, { zone: "America/New_York", disambiguation: "later" })`. `"reject"` gives an invalid date whose `reason` is `"skipped-time"` or `"repeated-time"`.
- 3bf3b50: **Breaking:** the fields of durations, intervals and rules are read-only properties.

  | Before                                                    | After                                                                              |
  | --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
  | `duration.years()` to `duration.milliseconds()`           | `duration.years` to `duration.milliseconds`, and new `microseconds`, `nanoseconds` |
  | `duration.locale()`, `interval.locale()`, `rule.locale()` | `localeName`                                                                       |
  | `interval.length()`                                       | `interval.length` (milliseconds)                                                   |
  | `interval.length("day")`                                  | `end.diff(start, "day")`                                                           |
  | `interval.duration()`, `interval.tz()`                    | `interval.duration`, `interval.timeZoneId`                                         |
  | `rule.count()`                                            | `rule.count`                                                                       |

  Below a second a duration splits as Temporal's does: 1.5 ms is `milliseconds` 1 and `microseconds` 500. `get("us")` and `get("ns")` do the same. `as(unit)` and `asDays()` and the like are still methods.

- c7a2c3e: **Breaking:** `endOf(unit)` ends at the last nanosecond of the unit: `endOf("day")` is `23:59:59.999999999`, not `23:59:59.999`. A time in the last millisecond of a day, which a database or Temporal can give, is now within `startOf("day")` and `endOf("day")`.

  - This is for every unit of a millisecond or longer, `endOf("millisecond")` included. `endOf("microsecond")` is the last nanosecond of the microsecond. Adding 1 ns to the end of a unit gives the start of the next one.
  - `toISOString()`, `toJSON()` and `toTemporal()` of an end have nine digits. `valueOf()`, `toDate()` and `format("SSS")` are still `999`, so code that compares `valueOf()` behaves as before.
  - To get the end of 0.5, use `date.endOf(unit).startOf("millisecond")`.
  - `preciseDiff` between the start and the end of a unit ends in `.999999999S`, and `diff` with a fraction is closer to the whole unit. In whole units of a millisecond or longer, that `diff` is the same as before. From the end of a unit to the start of the next one, `diff` in milliseconds was 1 and is 0.
  - An interval you make from `startOf` to `endOf` ends 999,999 ns later: its text has nine digits, and `count` without a unit counts one more millisecond (86,400,000 for a day).
  - `round` and `ceil` to `"ms"` or `"us"` of an end of a unit give the start of the next one, not `.999`.
  - `isSame`, `isAfter`, `isBefore`, `yuga.max` and the like give other results against a stored value that ends in `.999`: `date.endOf("day").isSame("2024-05-15T23:59:59.999Z")` was `true` and is `false`.
  - The end of a millisecond or microsecond of the last date JavaScript has is invalid.

- c53294e: **Breaking:** a date given to a factory made with `yuga.locale(tag)` takes that factory's locale: `he(date)` is in Hebrew, also when the date's locale was set with `.locale()`. To keep another locale, pass it in the call, `he(date, { locale: date.localeName })`. A factory whose locale was never chosen keeps the date's, as do the methods of a date. A recurrence rule follows the same rule for dates from another factory. `min`, `max`, intervals and rules keep a locale set by hand on a date of their own factory. This is also so for a factory made with a locale pack. `yuga.locale("en")` on a factory whose locale was never chosen is now a new factory, not the same one: it has the same locale data, `updateLocale` on either is seen by both, but a factory made from it with `with` is not the one `yuga.with` makes.
- 3bf3b50: **Breaking:** fields are read-only properties, and `set()` is the only way to change them.

  Read a field without calling it: `date.year`, not `date.year()`. Writing to it throws, as for any getter. An invalid date gives `NaN` for numbers and `null` for texts.

  | Before                                                      | After                                                         |
  | ----------------------------------------------------------- | ------------------------------------------------------------- |
  | `year()`, `hour()`, `minute()`, `second()`, `millisecond()` | `year`, `hour`, `minute`, `second`, `millisecond`             |
  | `quarter()`, `daysInMonth()`                                | `quarter`, `daysInMonth`, and new `microsecond`, `nanosecond` |
  | `month()` (0 to 11)                                         | `month` (1 to 12)                                             |
  | `date()`                                                    | `day` (day of the month)                                      |
  | `day()` (0 is Sunday), `isoWeekday()`                       | `dayOfWeek` (1 is Monday, 7 is Sunday)                        |
  | `weekday()` (0 to 6)                                        | `localeDayOfWeek` (1 to 7)                                    |
  | `week()`, `isoWeek()`                                       | `weekOfYear` (ISO) or `localeWeek`                            |
  | `weekYear()`, `isoWeekYear()`                               | `localeWeekYear`, `yearOfWeek` (ISO)                          |
  | `isoWeeksInYear()`                                          | `weeksInYear`                                                 |
  | `dayOfYear()`, `monthCode()`, `businessDaysIntoMonth()`     | `dayOfYear`, `monthCode`, `businessDaysIntoMonth`             |
  | `tz()`, `locale()`, `chronology()` on a date                | `timeZoneId`, `localeName`, `calendarId`                      |
  | `utcOffset()` (minutes)                                     | `offset` (text, such as `"-04:00"`)                           |
  | `year(2025)`, `hour(9)`                                     | `set("year", 2025)`, `set("hour", 9)`                         |
  | `month(0)`, `date(5)`, `day(1)`                             | `set("month", 1)`, `set("day", 5)`, `set("dayOfWeek", 1)`     |
  | `week(3)`, `dayOfYear(40)`                                  | `set("weekOfYear", 3)`, `set("dayOfYear", 40)`                |

  `tz(zone)`, `locale(name)`, `utcOffset(value)` and `chronology(id)` still convert a date.

  The short getters `y`, `M`, `D`, `h`, `m`, `s`, `ms`, `d`, `q` and `w` are removed: read the properties. `M` was 0 to 11 and `d` was 0 (Sunday) to 6, and in JavaScript a removed getter is `undefined` without an error.

  Units and objects:

  - `"date"` is no longer a unit. In `get`, `set` and objects, `"day"` (or `"d"`, `"D"`) is the day of the month, and `"dayOfWeek"` is the weekday. In `add`, `subtract`, `diff`, `startOf`, `endOf` and `round`, `"day"` works as before.
  - `toObject()` gives `{ year, month, day, hour, minute, second, millisecond, microsecond, nanosecond }`. Object input takes the same keys.
  - Months are 1 to 12 in objects and arrays, in and out. An object or array with a month or day below 1 is invalid, and so is an object with a `week` or `quarter` key.
  - A month or day past the end in an object or array is the last one, as in Temporal, where it rolled over: `yuga([2024, 13, 1])` is December 1, 2024 and `yuga({ year: 2024, month: 2, day: 31 })` is February 29. Nothing warns about it, so check code that counts on it, such as `month + 1` in December or day 0 for the end of a month. Use `add` and `endOf` instead. Hours and smaller units still roll over.

  `set()` (from `yugajs/addons/setters`):

  - `set(unit, value)` and `set(object)` take `{ overflow: "constrain" | "reject" }`, as Temporal's `with`. The order of the keys does not matter.
  - By default a value that is too large is clamped: day 32 in January is January 31. With `"reject"` the date is invalid.
  - Keys that conflict, such as `dayOfYear` with `month`, give an invalid date. Setting `dayOfYear` needs the setters and the day-of-year addons.
  - `yuga.$.handlers` no longer have `set`.

  Other changes:

  - `weeksInYear` counts the weeks of `yearOfWeek`, not of the calendar year. It is `NaN` for an invalid date.
  - An invalid date or duration gives `null` for text fields, such as `monthCode`.
  - `get` returns `NaN` for a unit it does not know.
  - Business days `workingDays` and the periods `week` option count 1 (Monday) to 7 (Sunday).
  - The types `yuga.Fields`, `yuga.Fields.Values` and `yuga.Fields.Accessors` are removed.

- 0ec0852: **Breaking:** in `yuga.interval(text)` (the `interval` addon), an end without its own offset or time zone is now wall-clock time in the start's time zone (the bracketed one, else the written offset): `2024-05-15T10:00Z/2024-05-16T12:00` ends at 12:00 UTC and `2024-05-15T10:00[Europe/Paris]/2024-05-17` at midnight in Paris, an end like these was read in the default time zone. A short end with only a time zone of its own no longer takes the start's offset: `2024-05-15T10:00Z/12:00[Europe/Paris]` ends at 12:00 in Paris, it was 12:00 UTC.

  To keep the old reading, write the end's own offset, for a date with its time: `2024-05-15T10:00Z/2024-05-17T00:00-04:00`. Text that only `Date` reads, such as `2024-05-16 3:00 PM` with `lenient-parse`, is still read in the system's time zone.

  Also fixed: the start's time zone name is no longer searched for the time, so a short end such as `12:00` works after `[America/Toronto]`, `[Asia/Tokyo]`, `[UTC]` or a `[u-ca=…]` annotation, and an end with its own time zone, such as `17[Europe/Paris]`, is read.

- 0ec0852: **Breaking:** `toString()`, `toJSON()` and `toLocaleString()` of an interval (the `interval` addon) write both ends as a date does, with the offset, the time zone and the calendar, where they wrote them in UTC. An interval in New York was `2024-05-15T14:00:00.000Z/2024-05-16T14:00:00.000Z` and is `2024-05-15T10:00:00-04:00[America/New_York]/2024-05-16T10:00:00-04:00[America/New_York]`. The code doesn't change and nothing fails to compile, so check what reads the text: a server, a JSON schema or a database column that takes only `Z` can reject the new JSON. Write `toISOString()` where you need UTC with `Z`.

  `yuga.interval(text)` reads the new text back to the same moments, time zones and calendars (a calendar other than ISO's needs `chronology`; without it the interval is invalid with the reason `"unknown-calendar"`). Text in UTC is read as before.

- 01e0cf8: **Breaking:** invalid values have a type of their own, so TypeScript makes you check a value that was read before you use it. What runs gives the same results.

  ```ts
  // Before
  yuga(input).add(1, "day");

  // After: `yuga(input)` is a `Yuga | Yuga.Invalid`
  yuga(input).or(null)?.add(1, "day");

  const date = yuga(input);
  if (date.isValid()) date.add(1, "day");
  else date.reason; // why
  ```

  What may be invalid:

  - Text, numbers, `Date`s, `null`, objects and arrays read by `yuga()`, `utc`, `tz`, `unix` or a format.
  - `yuga.duration()` of text, or of an amount typed `number`. Amounts written in the code (`duration({ minutes: 5 })`, `as const`) give a `Duration`.
  - `yuga.interval()` and `yuga.recurrence()`, and their methods that can fail (`withStart`, `withEnd`, `rule.with`, `rule.cancel`, `rule.move`, `keepLocalTime` on an interval).
  - `periods`, `parseZone`, `min`, `max`, `median` and `preciseDiff` given text.
  - A unit, a time zone or an offset from a `string` variable, and `set` with `{ overflow: "reject" }`.

  `yuga()`, a valid value and a `Temporal` value in the ISO calendar give valid values.

  **Breaking:** a calculation with a number written in the code gives a valid value, with a `number` one that may be invalid: `add`, `subtract`, `set`, `businessAdd`, `businessSubtract`, and `add` and `subtract` of a duration. To walk over days without a check per step, iterate an interval:

  ```ts
  // `monday.add(i, "day")` may be invalid: `i` is a `number`
  for (let i = 0; i < 7; i++) monday.add(i, "day").or(null)?.format("ddd");

  // Every `day` is valid
  for (const day of yuga.interval({ start: monday, duration: { days: 7 } }).iterate(1, "day")) {
    day.format("ddd");
  }
  ```

  `interval({ start, duration })` (or `end`) of a valid date and a duration written in the code that isn't negative is a valid interval. A generic wrapper around `round`, `floor` or `ceil` needs a constraint narrower than `number` (`<const N extends 15 | 30>`); one around `utcOffset` takes `(n: number)`, a narrower generic constraint doesn't work.

  A handler set with `yuga.$.handlers` may return an invalid date. A method that takes another date takes a valid one, or text as before, never an unchecked value.

  New on dates, durations, intervals and rules:

  - `isValid()` narrows the type both ways.
  - `or(fallback)` gives the value, or the fallback (a valid value or `null`) when it's invalid.
  - `reason` says why an invalid value is invalid:
    - date and rule: `"unreadable"`, `"unknown-zone"`, `"unknown-calendar"`, `"out-of-range"`, and of a date with the `disambiguation` addon `"skipped-time"` and `"repeated-time"`
    - duration: `"unreadable"`, `"out-of-range"`
    - interval: those of a date, and `"end-before-start"`

  New type names: `yuga.Yuga.Invalid`, `yuga.Yuga.Unchecked` (valid or not), and the same for `Duration`, `Interval` and `Recurrence`; `yuga.Readable` and `yuga.Duration.Readable` (what reading takes); `yuga.Of<typeof factory>` (the types of your factory's values); `yuga.ValueClass` (for an addon with its own kind of value).

  `Yuga.Valid`, `Duration.Valid`, `Interval.Valid` and `Recurrence.Valid` are removed: `Yuga`, `Duration`, `Interval` and `Recurrence` are the valid values.

  **Breaking:** numbers and texts written in the code that are not allowed are now type errors: the increments of `round`, `floor` and `ceil`, a `utcOffset` of a day or more, and the `year` and `day` starts of `periods`. With a `number` or `string` variable the result may be invalid.

- ce3675e: **Breaking:** With a list of formats and no strict parsing, a format that reads the whole text now wins over one that reads only its start: `yuga("3/4/2026 2:05 PM", ["M/D/YYYY", "M/D/YYYY h:mm A"])` keeps the time, whatever the order of the list. `Do` still takes any text right after its digits, so for a list with it the order can matter, as before (`15-May` with `Do` and `D-MMM`).
- 025219c: The addons keep microseconds and nanoseconds too.

  - `set` takes the units `microsecond` and `nanosecond`, and objects given to `add` or `subtract` take those keys. Other calendars, periods, `parseZone`, `toInstant` and object input keep both.
  - `diff`, `preciseDiff`, intervals, business days and recurrence queries are exact to the nanosecond, and `from` and `to` tell past from future within a millisecond. `diff`, interval steps, `preciseDiff`, `round`, `floor` and `ceil` take the units `microsecond` (`us`) and `nanosecond` (`ns`). The dates of a recurrence rule are still whole seconds.
  - A duration takes microseconds and nanoseconds, `as` totals in them, `add` and `subtract` take a number of them, and adding a duration to a date moves it by exactly that much (a fraction of a year, month, week or day is still to the nearest millisecond). The difference of two dates (`preciseDiff`, an interval's `duration()`) prints every digit and adds back exactly.
  - `format` and custom parse formats read and write 4 to 9 digits of a second's fraction (`SSSS` to `SSSSSSSSS`).

  **Breaking:**

  - `format("SSSS")` to `format("SSSSSSSSS")` used to write the milliseconds followed by `S`.
  - A duration's `toISOString()`, `toJSON()` and `toString()` write its part below a millisecond: `duration(1.5)` is `"PT0.0015S"`, it was rounded to the millisecond.
  - Adding or subtracting a duration with a fraction of a millisecond moves a date by it: `date.add(duration(1.5))` is 1.5 milliseconds later.
  - An interval made from a duration with a part below a millisecond (`{ start, duration: 1.5 }`) ends exactly that much later, it was rounded to the millisecond.
  - `splitBy` and `iterate` take any step down to a nanosecond, however it is spelled: `splitBy(0.5)`, `splitBy(0.5, "ms")`, `splitBy({ ms: 0.5 })` and `splitBy(duration(0.5))` step by half a millisecond, they made no parts. A fraction of a year, month, week or day is still rounded to the millisecond, so `splitBy(1e-9, "d")` makes none.
  - A step with a fraction of a millisecond is taken exactly: `splitBy(1.5)` over 2 milliseconds makes two parts, it made one.
  - `add` and `subtract` of a duration keep what is below a millisecond: `duration(1.5).add(1, "ms").toISOString()` is `"PT0.0025S"`, and sums and differences are exact to the nanosecond.

- b33ee64: **Breaking:** dates keep microseconds and nanoseconds, which were dropped before.

  - ISO 8601 strings are read to 9 fraction digits, and `Temporal.ZonedDateTime` and `Temporal.Instant` exactly.
  - `microsecond` and `nanosecond` read them. `add` and `subtract` take the units `microsecond` (`us`) and `nanosecond` (`ns`), and so do `get`, `startOf`, `endOf` and the comparisons.
  - A fraction of `ms`, `s`, `m` or `h` is kept to the nanosecond: `add(0.5, "ms")` moves 500 microseconds. Before 1970, `valueOf()` rounds such a date down: `yuga(-499).add(0.5, "ms").valueOf()` is -499, it was -498.
  - `isBefore`, `isAfter`, `isSame`, `isBetween`, `yuga.min`, `yuga.max` and `yuga.median` tell dates apart that are less than a millisecond apart. `valueOf()`, `toDate()` and `unix` stay in milliseconds, so `<` can't.
  - `toISOString()`, `toJSON()` and `toTemporal()` have the extra digits of a date that has them. A date without them prints as before.

- 8e037d7: **Breaking:** with the inputs addon, the order of the keys of an object given to `add` or `subtract` no longer matters. All amounts are added in one move, as `Temporal` and durations do: years, quarters and months first, then weeks and days, then hours and smaller units as time. Before, each key was added to the result of the one before: `yuga("2024-01-30").add({ days: 1, months: 1 })` was February 29 and is now March 1, the same as `add({ months: 1, days: 1 })`.
- 056b581: **Breaking:** `months` and `monthsShort` of your own, given without `$months` and `$monthsShort`, are now used in every template, also next to a day (`D MMM`). Before, a language `Intl` knows kept its own names there. Each of the two lists is decided on its own. To keep other names next to a day, give them as `$months` or `$monthsShort`. They are also what parsing reads there: the names `Intl` writes in a date are no longer read.
- 949de57: **Breaking:** `parseFormat` now returns `null` when there is no month name and a word it does not know stands between the numbers of a date, where it used to guess a format that could read the day as the month: `"4 März 2026"` in English, `"3/4 of 2026"`, `"2026-W14-2"`. Words of the locale's own long and medium dates (Spanish `"de"`, Japanese `"年"`) are still literal text. An engine without the locale's data doesn't know its words (Chromium has none for Mongolian). Two dates joined by a word (`"2024-01-04 to 2024-01-05"`) now give `null` too, as do long dates of locales whose month names change form in a date and were read right only in January (Hebrew, Basque, Kurdish, Mongolian, Tibetan). Some text in another language is still misread, such as `"März 4, 2026"` in English. Pass the `locale` the text is written in.
- 0fad6e4: **Breaking:** with `periods`, the order of the addons no longer matters. `w`, `ww`, `wo` and `gggg` are the week of the date's own periods, and `chronology()` or `locale()` with another calendar on such a date is invalid (`"unknown-calendar"`), whichever addon was installed first. Parsing still reads `w` and `ww` as the locale's week, so a custom week printed with them may not read back.
- b0b8d5f: Dates and date-times without a time zone: the `plain` addon adds `yuga.plainDate(value)` for a birthday or a holiday and `yuga.plainDateTime(value)` for a clock time that is the same everywhere. They are values of their own, with no zone to convert and no offset, so their date can't change by accident. Names and results follow `Temporal.PlainDate` and `Temporal.PlainDateTime`, `in(zone)` gives the moment in a zone, and `toTemporal()` gives the Temporal value. `set`, `diff`, `isBefore` and `until` come with the addons that give them to dates.
- 62e2c9b: Plain dates and date-times print in every locale: `format` (with the `localized-format` and `advanced-format` tokens), `toLocaleString`, and `from` and `to` of `relative-time`, with the same text as a date of the same clock. A token a value can't answer (the zone, the offset, the timestamp, the time of a `plainDate`) is written as it is, and a `plainDate`'s `LLL` and `LLLL` are its date. A `plainDate`'s relative time counts in days and longer ("today", "tomorrow", "in 3 days"), by the installed thresholds of a day and longer, and a locale's own `relativeTime` strings or an explicit `numeric` are used instead of those words. With the `disambiguation` addon, `in(zone)` takes its `disambiguation` option.
- 7f8aa36: **Breaking:** every interval has a `kind`, so an object of your own that implements `yuga.Interval` needs it. Plain dates and date-times now have intervals, business days and other calendars.

  - With the `interval` and `plain` addons, `yuga.interval(a, b)` of plain values, `yuga.plainDate.interval(…)` and `yuga.plainDateTime.interval(…)` make `PlainDateInterval` and `PlainDateTimeInterval`, with the methods of an interval. They exclude their end. `{ start, last }` makes a date interval from its last day, `last` reads it, and `format` and `formatRange` name the first and last day it contains, in every language. `kind` is `"zoned"`, `"date"` or `"date-time"`.
  - `intervals()` of an all-day or floating recurrence rule gives plain intervals: an all-day rule gives one of a day, or of its `duration`. `between()` takes them, and `merge` and `xor` do too.
  - With `business-days`, a plain value has `isBusinessDay`, `businessAdd`, `businessDiff` and the rest, and `holidays` may be plain dates.
  - With `chronology`, a plain value has `chronology(id)`.

- a371009: Plain dates and date-times have more of the methods of a date, each with its addon: `startOf`, `endOf`, `dayOfYear`, `isLeapYear`, week numbers, `preciseDiff`, `locale()`, `isBetween`, `yuga.min`, `yuga.max` and `yuga.median`, `toObject`, `toArray`, `round`, `floor` and `ceil` on a date-time, `calendar()`, `isToday`, `isTomorrow`, `isYesterday`, `fromNow` and `toNow`. With the chronology addon, their parts may name the month by `monthCode`. `yuga.preciseDiff(a, b)` takes plain values, and with the custom-parse-format addon `yuga.plainDate` and `yuga.plainDateTime` read text with a format.
- 1baf85d: **Breaking:** `toTemporal()` gives equal values, but not always the same object, also for a date made from a `Temporal.ZonedDateTime`: compare two results with `equals`, not `===`. For addon authors, `create` of a factory's class takes four arguments, it no longer takes a `Temporal.ZonedDateTime` as a fifth.

  Creating a date is faster.

- 413a87f: **Breaking:** an ISO 8601 date or time that doesn't exist is now invalid, with and without an offset, where it was read as another date: month `00` or `13`, day `00` or past the end of its month (`2026-02-30`), hour `24` and up, minute `60` and up, second `61` and up (a leap second, `:60`, is still read as `:59`). An offset past `+23:59` or `-23:59` is invalid too (`2024-05-15 10:20+24:00`), as in Temporal. Day.js rolls these over. This covers `yuga()`, `yuga.utc`, `yuga.tz` and `parseZone`. Clock times that a time zone skipped still move, and formats with a template still roll over. With `lenientParse`, text in the shapes core reads is checked the same (`2026-02-30Z` is invalid), and shapes only the addon reads still roll over (`20260230`). A space-separated time with an offset out of range is still read by `lenientParse`, as before.
- d509549: **Breaking:** `yuga.recurrence(text)` reads a whole iCalendar event, alone or in a `VCALENDAR`: its length from `DTEND` or `DURATION`, and events with a `RECURRENCE-ID` that cancel or move single occurrences. Other properties and components are left out, so text with a `UID`, a `SUMMARY` or a `DTEND`, invalid before, is now a rule. A strict rule reads the same text as before.
- 4b6adf1: **Breaking:** in a recurrence rule, a date without a time in `exclude` (`"2027-03-16"`, a `plainDate`, iCalendar `EXDATE;VALUE=DATE`) skips every occurrence that starts on that day in the rule's time zone. It used to mean midnight. To remove only the occurrence at midnight, write the time: `"2027-03-16 00:00"`.

  **Breaking:** `until` as a date without a time (`"2027-03-16"` or a `plainDate`) includes that whole day, with `strict` too. It used to end at midnight. For the old end, give the time: `until: "2027-03-16 00:00"`. Reading iCalendar with `strict` now takes a date-only `UNTIL` on a rule with a time, as reading without it does.

  `exclude` takes intervals with the `interval` addon: every occurrence that starts in one is skipped, its end excluded. `rule.options.exclude` can then hold days as `"2027-03-16"` and intervals, so its type includes `string`. `toString()` writes each skipped occurrence as an `EXDATE`; a rule with more than 1,000,000 of them is written as `"Invalid Recurrence"`. In development, an excluded time that is no occurrence, on a day that has one, logs a warning.

- b44f20a: Recurrence rules have `cancel(date)` and `move(from, to)`, which return a new rule with one occurrence cancelled or moved. An occurrence can be moved again or back.
- 6d48d2d: Recurrence rules have an `overrides` option: occurrences that happen at another time or with another length. `rule.move(from, to)` adds one, `rule.move(from, to, { duration })` changes the length too, and `rule.duration(date)` is the length of that occurrence. `contains`, `intervals` and `conflicts` use an occurrence's own length. `toString` writes them as `EXDATE` and `RDATE` (with `VALUE=PERIOD` for a length of its own), `yuga.recurrence(text)` reads periods, also in a changed event with another length. `tz`, `utc` and `local` keep each override on its occurrence, and a change with `with` drops the overrides whose occurrence is gone. RFC 5545 has no period of no time, so an occurrence that an override gives no length, in an all-day rule or one with a `duration`, is written as `PT0S`, which other readers may reject. `humanize()` says a moved occurrence as "with 1 moved date"; locale packs have a new `movedDates` phrase, and an `order` without `{moved}` writes it last.
- dab85e6: **Breaking:** an all-day recurrence rule gives dates (`plainDate`), and a rule can repeat at a floating time (`plainDateTime`). Before, both were instances in a time zone, so converting an all-day occurrence to another zone could move it to the day before.

  ```ts
  const start = yuga.tz("2024-05-10", "Asia/Jerusalem");

  if (start.isValid()) {
    const birthday = yuga.recurrence({ frequency: "yearly", start, allDay: true });

    // Before: an instance, 2025-05-09 17:00 in New York
    // After: the date 2025-05-10, the same everywhere
    birthday.or(null)?.next("2025-01-01");
  }
  ```

  `rule.kind` is `"zoned"`, `"date"` or `"date-time"` and narrows the rule's type. A rule read from text, or with `allDay` as a `boolean`, can be any of the three.

  What changes in code:

  - The occurrences and dates of `options` of a date or date-time rule have no `toDate` or time zone. `yuga.tz(String(day), zone)` gives an instance.
  - `timeZoneId` is `null` for these rules, `utc`, `local` and `tz` return a date rule as it is, and `tz` gives a date-time rule a zone at the same clock times.
  - An ordinary date given to such a rule is read as the clock it shows, a `with({ start })` included. A moment (a `Temporal.Instant`, text with a `Z`, a number) is read by the clock `yuga()` shows for it. `conflicts` reads these rules in the other rule's time zone.
  - Text whose `DTSTART` has no `TZID` or `Z` is a floating rule, not one in the default time zone. Add a `TZID`, or call `rule.tz(zone)`. Text that an earlier version wrote for a rule in the system's zone without a default zone reads this way too.
  - All-day rules are written without `X-YUGA-TZID`, and it is ignored when read.
  - The annotation `yuga.Recurrence<Ids>` means a rule of any kind, `yuga.Recurrence<Ids, "zoned">` one with a time zone.
  - The recurrence addon installs the `plain` addon. An addon that lists recurrence in its `requires` names `"plain"` among its ids too.

- a27d658: **Breaking:** with a default time zone, a rule in the system's zone (a `start` made with `local()`) reads text without an offset in its own zone, not in the default one: in `until`, `dates`, `exclude` and the queries (`next`, `between`, `contains` and the others). With the default zone `Asia/Tokyo` on a system in New York, `contains("2024-05-17 05:00")` matched the occurrence at 16:00 New York time on 16 May; now write `contains("2024-05-16 16:00")`.
- 8c0cf80: Recurrence rules have `utc()` and `local()`, as intervals do, and `timeZoneId`, the id of the rule's time zone.
- 0d845a5: **Breaking:** `toString()` and `toJSON()` of a date give Temporal's text, `2024-05-15T10:00:00-04:00[America/New_York]` (`[u-ca=hebrew]` for another calendar), where `toString()` gave `Wed May 15 2024 10:00:00 GMT-0400` and `toJSON()` gave `2024-05-15T14:00:00.000Z`. The code doesn't change and nothing fails to compile, so check what reads the text: a server, a JSON schema or a database column that takes only `Z` can reject the new JSON. Write `toISOString()` where you need UTC with `Z`, and `format("ddd MMM DD YYYY HH:mm:ss [GMT]ZZ")` (the `format` addon) for the old text of `toString()`: it keeps the date's time zone, where `toDate().toString()` writes the system's. Writing the new text takes longer than before, `toJSON()` most of all, since it now writes the wall clock and the zone: where a UTC string is enough, `toISOString()` is the fast one.

  `yuga()` reads that text back to the same moment and time zone, without the `iso` addon. A calendar other than ISO's needs `chronology`; without it the date is invalid with the new reason `"unknown-calendar"`. With `chronology` and `iso`, text with a calendar and no time zone (`2024-05-15[u-ca=hebrew]`, `PlainDate`'s `toString()`) is read too.

  **Breaking:** `toTemporal()` and `toPlainDate()` keep the date's calendar, so with `chronology` their fields are that calendar's. Where you need ISO fields, write `toTemporal().withCalendar("iso8601")` or `toPlainDate().withCalendar("iso8601")`. A `Temporal` value in another calendar keeps it with `chronology`, and is invalid (`"unknown-calendar"`) without it. `periods` of a date in another calendar gives that reason too.

  **Breaking:** `toLocaleString()` of a date gives `Intl`'s text (`5/15/2024, 10:00:00 AM GMT+2`), where it gave the text of `toString()`, and it now uses its locales and options: `date.toLocaleString("de", { dateStyle: "long" })` is `15. Mai 2024`. Node.js writes a date before 15 October 1582 as the Julian day (1500-01-01 as `12/23/1499`), which `Intl.DateTimeFormat` does not; the `locales` addon fixes this except in the `buddhist`, `roc` and `japanese` calendars. A duration's `toLocaleString(locales, options)` uses its arguments too.

  **Breaking:** a duration's `toLocaleString` takes the locales first, as `Intl` does: with `duration-format`, write `duration.toLocaleString(undefined, { style: "long" })` where you wrote `duration.toLocaleString({ style: "long" })`. Without that addon it gave the ISO text (`P1D`) and now gives words (`1 day`): write `toISOString()` for the ISO text.

  **Breaking:** `zone-names` no longer adds the zone's name to `toString()`; use `offsetName()`.

- 2cfd55c: Three new methods, with `Temporal`'s names and results.

  - `a.equals(b)` is whether two dates are the same moment (to the nanosecond), in the same time zone and of the same calendar. `isSame` still compares the moment only. A `Temporal.ZonedDateTime` can be given, its calendar is compared too.
  - `a.until(b)` and `a.since(b)`, in `yugajs/addons/duration`, give the time between two dates as a duration: hours and smaller by default, or years, months and so on with `largestUnit`, rounded with `smallestUnit`, `roundingMode` and `roundingIncrement`. `until` is positive when `b` is later, the opposite sign of `diff`. Nothing throws: where `Temporal` does, the duration is invalid.

- 7a1dd92: **Breaking:** `add` and `subtract` move by a fraction of a day, week, month, quarter or year the same as `interval({ start, duration })`: the whole units on the calendar first, then the rest as time, with a day of 24 hours, a week of 7 days, a month of 30 days and a year of 365 days. Before, the amount was rounded or cut: `yuga("2024-01-01").add(1.5, "month")` was February 1 and is now February 16. The same holds for a duration or a plain object with such a part (`{ days: 1.5 }`) added to a date. `Temporal` throws for these.
- 28f3f52: Calendar files with Windows time zone names, as Outlook and Exchange write them (`DTSTART;TZID=Pacific Standard Time:…`), can be read: `yuga.define({ zones: windows })` with `import windows from "yugajs/zones/windows"`, on a factory with the `recurrence` addon. `zones` also takes an app's own names (`{ "Head Office": "Europe/Paris" }`). A rule keeps the IANA name, so `toString()` writes that.

</details>

### Patch Changes

<details>
<summary>24 changes</summary>

- 6c92547: Apps get less code for addons they don't use: what `recurrence` does with `chronology`, `interval` and `observable`, and `weeks` with `customParseFormat`, is now in an app only when it imports both (Rollup, Rolldown, Vite and webpack drop it, esbuild keeps it). `core.with()` works as before, in either order.

  A `w` or `ww` token that your own addon adds to `yuga.$.parseTokens` before `weeks` now stays.

- 9bc4a44: `businessAdd` and `businessSubtract` by months, quarters and years step on the calendar date. A time that the clocks skipped at midnight no longer moves the count to the next day, which skipped a month when that day wasn't a working day.
- 2397364: `diff` in months, quarters and years with `float` no longer returns `0` between the two times of a repeated hour (the same wall time before and after the clock goes back): they are not the same moment.
- 2cfd55c: A copy of a duration keeps every part: `locale()`, `clone()` and `yuga.duration(duration)` no longer rebalance it, so `PT24H` stays 24 hours and `PT90M` stays 90 minutes in another language.
- 0d845a5: The text the engine writes is CLDR's in two more places where WebKit on Linux differed: Spanish's `p. m.` has a plain space, and `ar` (without a region) has Latin digits, in ranges, durations, relative times and, with the `locales` addon, `toLocaleString`. Ask for Arabic digits with `ar-u-nu-arab` or the `numberingSystem` option.
- 9bc4a44: A locale object that inherits from a built-in or loaded one (`Object.create`, a class instance) uses its own `months` and `monthsShort` next to a day too (`D MMMM`), as a copy made with `{ ...locale, months }` does. Nothing is written to the object, and a frozen one no longer throws when it is formatted.
- ecd4de6: With the inputs addon, `add` and `subtract` of a date take a `Temporal.Duration`, as their types say. They threw a `TypeError`.
- 51efbd0: Fixed: `count("hour")` of an interval in another calendar could miss hours in a time zone whose offset isn't a whole number of hours.
- c762997: Business days: where the clocks skip the hour before midnight, `businessAdd`, `businessSubtract`, `nextBusinessDay` and `previousBusinessDay` (by days and by weeks) now stay on the working day, an hour earlier, instead of keeping the day or ending on the day after.

  A holiday function is asked about the day being tested there too, not the day after. Moves by several weeks now keep the start's time of day after a week on which the clocks skipped it (`2024-03-03T02:30` in New York plus 2 weeks is 02:30, no longer 03:30), and a week move with a holiday function that was invalid across such a change now gives a date.

  A holiday function is no longer asked about a day that the zone skipped (it was given the day after).

- 3bf3b50: An object with a `NaN` field (`toObject()` of an invalid date) is an invalid date, not today.
- 0d845a5: A negative duration keeps the direction mark before its minus in the words of a locale pack (Arabic, Urdu), so right-to-left text doesn't move the minus to the other side of the number. On Safari, a short Hebrew duration (`style: "narrow"`) that starts with a negative two keeps its minus too.
- 9bc4a44: The year `-000000` is an invalid date, as in `Date.parse` and Temporal, also with a format string (`YYYY`, `Y`). Before, it was read as the year 0.
- 9bc4a44: `parseFormat` reads a number with 年, 月 or 日 (or 号, 년, 월, 일) after it as that part of the date, whatever the locale's order. Before, `"2024年1月4日"` in `zh-HK` and `zh-MO` had the day before the month. In locales that don't write these characters, a text such as `"1月4日"` is now `null` instead of being read as hours and minutes.
- 9bc4a44: `parseFormat` reads a weekday written right after 日 or 일 (`"2024年1月4日星期四"` with `{ locale: "zh" }` is `YYYY[年]M[月]D[日]dddd`).
- 3bf3b50: Periods with a `day` start: a change that lands in the repeated hour of a fall back keeps the offset of the date, as without periods.
- 7a1dd92: Duration text no longer writes numbers with an exponent: `yuga.duration({ seconds: 1e22 }).toString()` is `PT10000000000000000000000S`, not `PT1e+22S`.
- 6d48d2d: A date in a recurrence rule's `exclude` stays excluded when the rule moves to another time zone with `tz`, `utc` or `local`, also when it is in `dates`. Before, it could come back after a clock change that one zone has and the other doesn't.
- a27d658: The iCalendar text of a rule in the system's time zone (`toString()`, `toJSON()`) names that zone, so it reads back as the same moments on another computer and with a default time zone. Before, the text had no zone.

  ```ts
  // The system's zone is Europe/Paris
  yuga.recurrence({ frequency: "daily", count: 2 }, "2024-05-14 09:00").toString();

  // Before: DTSTART:20240514T090000
  // After:  DTSTART;TZID=Europe/Paris:20240514T090000
  ```

- a27d658: `toString()` of a rule keeps more of the second times of a repeated hour: an added date and an excluded one there are written in UTC (`Z`), on a line of their own, where they read back an hour earlier before. The rule's start there still reads back as the first time.
- a5afa9b: A yearly rule with `BYWEEKNO` finds its dates of a week that runs across New Year with `contains`, `next`, `previous` and `between` too: `all()` listed them, the others could miss them. The same goes for a date that a clock change moves past the end of its day (Singapore skipped the last half hour of 1981).
- a27d658: `Temporal`, native or a polyfill, is required. Without it, recurrence rules in a named time zone, `$.offsetWindow` in one, `duration.toTemporal()` and `yuga.with(inputs)` throw a `ReferenceError`, as core does, instead of giving an empty or wrong result.
- 825d91f: Strict parsing now reads the text of a locale registered under a different key from its `name`. For example, a copy of English with its own month names works even if its `name` is still `"en"`.
- 366095b: A value typed as a union of factories with different addons (`withRelativeTime | withChronology`) can be called. Before, `yugajs/addons/relative-time`, `yugajs/addons/disambiguation` or another addon that adds a key to a locale could make it "not callable".
- 056b581: `updateLocale` now keeps `$months` and `$monthsShort` given together with `months` and `monthsShort`, whatever the order of the keys. Before, one written first was dropped.

</details>

<!-- -->

## 0.5.2

### Patch Changes

<details>
<summary>7 changes</summary>

- a7d8c43: `startOf("month")` and `startOf("day")` are about 30% faster than in 0.5.1, `duration(number, unit)` about 10% and `format` about 3%.
- 94fce29: `conflicts` of two rules without an end that never meet takes microseconds rather than milliseconds in a time zone with clock changes, when the rules are at other hours than the clock changes.
- b374dc7: Business days now work across a calendar day that a time zone skipped (Apia had no 2011-12-30): `businessAdd`, `businessSubtract`, `nextBusinessDay` and `previousBusinessDay` move and end on a working day, by weeks too, and `monthBusinessDays` lists no day twice. The skipped weekday is still counted, as before.

  English rule descriptions now put "the" before a numbered weekday: "every month on the last Friday", not "every month on last Friday".

- 7fa01c6: `parseFormat` now takes time in proportion to the text's length, so long text no longer takes seconds. It also keeps a word whole when a letter outside the Basic Multilingual Plane follows a month, weekday or meridiem name in it (`May𠮷`). `relativeTime` (and a duration's `humanize`) with a `thresholds` list whose first steps have no `d` now skips them, instead of answering "a few seconds" for any distance.
- 51ff0e8: With a language's range pack, more date ranges print the text of Node's `Intl` in Chromium, Firefox and WebKit: hours alone, a short month with a weekday, and hours at night and noon in Chinese. The Somali pack prints the right form of September in a range of months alone.
- ac3fd50: With a language's range pack, date ranges with a short month (alone, with a year, or with a year and a day) print the text of Node's `Intl` in Firefox and WebKit too, and so do ranges of a single moment with hours, or hours and minutes.
- 1b63b28: - A `Temporal.Duration` passed with a unit gives an invalid duration instead of throwing.
  - `undefined` counts as left out in a locale given to `define` and in a part of a duration object (`{ hours: 1, minutes: undefined }`), also in recurrence rules, `splitBy` and `iterate`.
  - With `exactOptionalPropertyTypes`, options, the parts of a duration object and `weekStart` and `yearStart` in `define` may be `undefined`.
  - `min`, `max` and `median` take read-only lists.

</details>

<!-- -->

## 0.5.1

### Patch Changes

<details>
<summary>26 changes</summary>

- 180db5f: `isBetween` is `false` when the instance or a bound is invalid (Day.js is `true` there for some inclusivities). A year of another calendar with 13 months has four quarters: the 10th month and later are the fourth, which ends with the year.
- 8bbbdb6: The `iso` addon reads years with a sign and 6 digits (`+010000`, `-000001`) with a time zone or other annotation, so `toTemporal().toString()` of a year outside 0000 to 9999 reads back. They were invalid.
- c0e5c22: `durationFormat` installs under SES `lockdown()`, and `String(duration)` prints the ISO 8601 text of `toISOString()` instead of `[object Object]`.
- d951ade: `conflicts` of a window of months against an hourly, minutely or secondly rule, in a time zone with clock changes, no longer throws `RangeError` and finds the conflict: it reads the rules only up to the first pair.
- ff4d8c1: `defineAddon` compiles with `dependencies` that install addons of their own (`defineAddon<undefined, "mine" | "calendar">(addon, [calendar])`), and with only a config type. A generic factory that requires an addon with members gated on another addon keeps its other members, and the examples of `defineAddon` compile under `strict`. `diff` and an interval's `length` count days for the date's spellings (`"date"`, `"D"`), where they gave milliseconds, as Day.js still does, and `"isoweek"` and `"IsoWeek"` are units in types. Months, quarters and years from a start in the second pass of a repeated hour are no longer one short.
- 0b34718: The ISO 8601 text of a duration with parts of different signs keeps each part's sign (`{ months: 1, days: -1 }` is `P1M-1D`, not `-P1M1D`), so it reads back as the same duration.
- a533574: Range packs print CLDR's text for two-digit hours in `gu` and `kn`, for the parts of the day in `zh` and `ar`, and for the month's digits in `ar` with `numberingSystem: "arab"`.
- 831295b: Durations, intervals and recurrence rules made by another copy of yugajs (0.5.1 or later) are recognized, so `isDuration`, `isInterval`, `isRecurrence` and the methods that take one work with them.
- 7607626: In production, Node's `console.log` and `util.inspect` print instances of factories made by `with` as `Yuga {...}`, not under a minified name such as `i`.
- 5fe850e: `values.map(yuga)` now reads every value: a number as the second argument (the index `map` passes) is no format or unit, also in `yuga.utc`, `parseZone`, `duration` and `periods`.
- 9fc583b: With a language's packs, `from`, `to` and a duration's `humanize` print CLDR's text on Safari for Linux (WebKit), also with `numeric: "auto"` and `"never"`.
- f740f36: Frozen instances and recurrence rules can be read, and equal ones stay deep equal whichever was read. A `Date` of another realm (`vm`, iframes, jsdom) or made before a mock replaced `Date` is read. With `yugajs/addons/inputs`, an object with a key that isn't a unit is now invalid (a serialized Firestore timestamp read as a date in 2080), though Day.js ignores such keys.
- 61a3570: In types, a generic function that requires an addon (`Factory<Ids | "format">` or `Yuga<Ids | "format">`) can call the methods the addon adds to an instance.
- cd65387: Lithuanian and Bulgarian `MMM` is the month's name rather than `03`, and `L` and `LL` of a tag with Chinese decimal digits have the month's number rather than its name. `customParseFormat` reads back month and weekday names with spaces, digits or a hyphen, such as Japanese `10月`.
- 293d7c9: A tag with non-Latin digits keeps its month names (`fi-u-nu-arab` no longer prints them as bare numbers), and the names given to `yuga.define` for a tag also apply to it with a Unicode extension (`he-u-nu-latn`).
- e817acb: `conflicts` now answers for a window of hours against a minutely or secondly rule (an 8-hour shift against "every minute"), which it reported as undecided with `decided: false`.
- 532c478: A factory shared by a package compiled to declarations keeps its addons' types in the apps that use it, with no extra import in the package. A key that an addon's config doesn't have, as in `yuga.with([businessDays, { weekend: [6, 7] }])`, is now reported by its name.
- dd047b4: Four fixes. `yuga.every` no longer spins when a time zone falls back by part of the unit (Lord Howe's 30 minutes) or back over midnight. A fraction of a second without an offset is now a fraction (`"10:00:00.5"` is 500 ms, not Day.js's 5 ms). A duration with a fraction of a second is the exact number of milliseconds (`PT1.005S` is 1005). The text of a recurrence rule in a fixed offset (`TZID=+03:00`) reads back.

  Differences from Day.js: without an offset, `".5"` is 500 ms and `".12"` is 120 ms (Day.js reads 5 and 12 ms), formats with `S`, `SS` and `SSS` are unchanged; a duration of `1.005` seconds is 1005 ms (Day.js has `1004.9999999999999`).

- dd47502: With a range pack, ranges print CLDR's month names in every month where an engine wrote them apart (`Sept` in British English, `мар.` in Russian, October in Hindi, `05.03` in Turkish), and two times within the same minute print CLDR's text for options without seconds.
- 963948c: With a range pack, more ranges print CLDR's text in every engine: minutes apart within an hour, a day or a moment of a date style, minutes, seconds, two-digit hours and months asked for alone, month names such as `Sept` or `июн.`, night hours, 12-hour times with `hour12: true`, Greek months with an era and the no-break space in `ar-IQ`'s month names.
- 48ccd9d: A partial locale defined under a name `Intl` has no data for is registered, over English. Plain objects of another realm (`vm`, iframes) or without a prototype are read like this realm's, and `set` with a class instance is invalid instead of throwing.
- ec30e00: Durations take every unit `yuga.Unit` spells: `"date"` and `"D"` are a day and `"quarter"` is three months (`get("quarter")` is `NaN`, a duration has no such part), where they were invalid or `0`. `"MS"`, `"S"`, `"H"`, `"W"`, `"Y"` and every casing of `"isoWeek"` are typed, in units and in a rule's `frequency`.
- 4de7c58: The docs in the types now say what the library does, for example that parsing an RFC 9557 string needs `yugajs/addons/iso` and an RFC 2822 string `yugajs/addons/rfc2822`.
- 28a58d3: `yuga.utc()` of an instance or a `Temporal.ZonedDateTime` in another time zone now gives the same moment in UTC, as Day.js does; it kept their time zone.
- 79337a3: Four fixes. `yuga.every` in an unknown zone has an invalid `current`, not the local time. An all-day recurrence rule ignores `byHour`, `byMinute` and `bySecond`, and is invalid with an hourly or faster frequency (RFC 5545). An empty interval overlaps nothing, unlike Luxon's. A function of `yuga.augment` that throws isn't kept, so the factory keeps working and the key can be used again.
- 28a58d3: A zero month or day read by a format (`"2024-00-10"`) is now the first, as in Day.js, instead of rolling back to the previous month or year; strict parsing still rejects it.

</details>

<!-- -->

## 0.5.0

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

### Minor Changes

<details>
<summary>28 changes</summary>

- 15ea7f2: **Breaking:** extensions and plugins are now one kind of import, **addons**, and the import paths change. The old paths are removed with no aliases.

  | Before                                                                                       | After                                                                                               |
  | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
  | `yugajs/extension/<name>`                                                                    | `yugajs/addons/<name>`                                                                              |
  | `yugajs/plugin/<name>`                                                                       | `yugajs/addons/<name>`                                                                              |
  | `localeDataExtension` from `yugajs/extension/locale-data`                                    | `localeData` from `yugajs/addons/locale-data`, which adds both the instance and the factory methods |
  | `templateFor` from `yugajs/extension/localized-format`                                       | not public, the code addons share is internal                                                       |
  | `intlNameOf`, `rtfOf`, `unitWords` and `relativeWords` from `yugajs/extension/relative-time` | not public, the code addons share is internal                                                       |
  | `weekYear` from `yugajs/extension/weeks`                                                     | not public, the code addons share is internal                                                       |
  - `yugajs/addons` is one entry of every addon, as named exports: `import { recurrence, duration } from "yugajs/addons"`. A bundler keeps only the addons you use, each costs what it does through its own `yugajs/addons/<name>`. Without a bundler (Node.js, a test runner, a CDN) it loads all of them, use `yugajs/addons/<name>` there.
  - `templateFor`, `intlNameOf`, `rtfOf`, `unitWords`, `relativeWords` and `weekYear` are no longer exported: the code addons share is internal, and the addons import each other only when one depends on the other (`duration` for `duration-format`, `interval` and `precise-diff`).

- 9865a6a: Factories built separately combine: `a.with(b)`, or `a(b)`, gives a factory with a's addons and then b's, each with the config it has in its factory, the same as `yuga.with(addonA).with(addonB)`.

  - The types follow: `a.with(b)` and `a(b)` are `Factory<IdsA | IdsB>`.
  - An addon in both with different configs gets b's (the later one wins, as with `[addon, config]`). An addon b has with no config (a dependency or a bare mention) keeps the config a has for it.
  - A factory mixes with addons and tuples in one call: `a.with(b, [tz, { zone: "UTC" }])`.
  - Nothing new returns `a` itself. An addon or another function passed to a factory is still parsed (an invalid instance).

- f69ebcd: **Breaking:** core is now only the engine (time zones and offsets, fields, parsing ISO 8601 strings and numbers, units, `add` and `subtract`, the getters, `with`, `$`, `valueOf`, `yuga.unix`, `toDate`, `toISOString`, `toJSON`, `toString`, `isValid`, `toTemporal`, Node.js inspect in development). Everything else Day.js has is an addon you install with `yuga.with(...)`. The old behavior is removed from core with no aliases. Without an addon its members are absent from that factory's types (a type error), and at runtime they are not there.

  | Was in core                                                                              | Addon (`yugajs/addons/<name>`) | Without it                                                                                                                                                                              |
  | ---------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `startOf`, `endOf`, `isBefore`, `isAfter`, `isSame`, `isSameOrBefore`, `isSameOrAfter`   | `bounds`                       | the methods are absent                                                                                                                                                                  |
  | `format`, its tokens, `yuga.$.format` and `yuga.$.formatToken`                           | `format` (installs `locales`)  | no `format`                                                                                                                                                                             |
  | `yuga.locale`, `yuga.locales`, `yuga.en`, `yuga.Ls`, `instance.locale()`, `{ locale }`   | `locales`                      | none of them, every instance is English (`en`, weeks start on Sunday). Locales built from any tag through `Intl`, and `yuga.$.localeOf` are the addon's                                 |
  | `set` and the setter forms of the unit methods (`hour(5)`, `month(1)`)                   | `setters`                      | `hour()` and the other unit methods only read (in JavaScript without types `date.month(3)` ignores the argument and returns the month). `inputs` (the object form of `set`) installs it |
  | `get`                                                                                    | `get`                          | no `get`, use `hour()` and the other getters                                                                                                                                            |
  | `toString` with the zone's name, `toUTCString`, `offsetName`                             | `zoneNames`                    | `toString()` has the numeric offset where the name was (`Mon Dec 21 2026 10:00:00 GMT+0200`), the same in every engine. `toUTCString` and `offsetName` are absent                       |
  | RFC 2822 strings (`Wed, 15 May 2024 10:20:30 +0200`)                                     | `rfc2822`                      | invalid                                                                                                                                                                                 |
  | `2024/05/15`, `20240515`, `2024-5-5`, `May 15, 2024` and the other forms of `Date.parse` | `lenientParse`                 | invalid. Core reads ISO 8601 (`2024-05-15`, `2024-05-15T10:20:30Z`, with an offset or an expanded year) and nothing else                                                                |
  | `diff`, with `yuga.DiffOptions`                                                          | `diff`                         | absent                                                                                                                                                                                  |

  To migrate, install what you use (a Day.js project takes all of them, the codemod writes this):

  ```ts
  import { yuga as base } from "yugajs";
  import {
    bounds,
    diff,
    format,
    get,
    lenientParse,
    rfc2822,
    setters,
    zoneNames,
  } from "yugajs/addons";

  export const yuga = base.with(
    diff,
    bounds,
    format,
    get,
    lenientParse,
    rfc2822,
    setters,
    zoneNames
  );
  ```

  - Addons list the addons they use as `dependencies`, which are installed first with their default config, so `weeks` installs `format` and `setters`, `interval` installs `duration`, `diff`, `bounds` and `format`, and `recurrence` installs `zoneNames`, `bounds`, `format` and `setters`. `duration`, `durationFormat`, `interval` and `preciseDiff` don't install `setters`. Check `dependencies` of the addons you use, not the addons they pull in.
  - `format` installs `locales`: a locale switched by a tag needs nothing more.
  - `yuga.$` loses `localeOf`, `format`, `formatToken` and `intlName` (public in 0.4.0): the `locales` and `format` addons set `localeOf`, `format` and `formatToken` on their factories, `intlName` is internal to the `locales` addon (and `intlNameOf` is no longer exported). It gains `rfc` (the hook of `rfc2822`) and `localeName` (the hook of `locales`), both for addons, `valueOfAdd` and `previous(name)` (for addons that wrap a method: it gives the holder `{ f }` of the method this factory's class had before the addon).
  - The type `yuga.Fields.Mutators` is removed. `toISOString`, `toJSON` and `toString` stay in core: `JSON.stringify(date)` is the ISO string and `String(date)` the numeric-offset form.

- 652ee36: New addon `yugajs/addons/custom-chronology`: it adds calendars that `Temporal` and `Intl` don't know (a fiscal 4-4-5 calendar, the Jalali calendar, a historical one). Register them with `yuga.define({ calendars })`, under lowercase ids other than `"gregory"` and `"iso8601"`. A calendar is a few functions (`fieldsOf`, `isoOf`, `addMonths`, `daysInMonth`, `monthsInYear`, and optional `names` and `inLeapYear`), and a registered id works as a built-in one in `chronology()`, the `chronology` of a config, `format`, `add`, `startOf`, `endOf`, `diff`, `set`, `daysInMonth()`, `dayOfYear()` and `isLeapYear()`. A function that throws or returns a value that isn't a date makes the instance invalid, it never throws. Its ids join `yuga.Chronology` through declaration merging of `Chronologies`. The chronology addon finds them through two new hooks of `yuga.$.calendar`, `known` (whether a calendar id is valid although `Intl` doesn't know it) and `names` (the name of an instance's month or era).
- 3febe73: **Breaking:** yuga no longer checks for values outside its declared types, which makes core and every addon smaller. Values of the declared types never throw: an invalid date, duration or rule, `NaN`, an unknown unit spelling the types allow, or a zone, locale or calendar that Temporal or Intl can't use still give an invalid result, `null` or the documented fallback. Values outside the declared types (a number where a unit name is declared, a class instance where a plain object is declared) may throw. A throw from your own code (a revoked proxy, a getter or trap that throws, a callback, an augmenter, an addon's install function) reaches you unchanged instead of becoming an invalid result.

  `updateLocale` with a required field (`name`, `months`, `weekdays`, `ordinal`) set to `undefined` keeps that field.

- 6c49ea2: **Breaking:** a locale object is no longer taken where a locale is chosen: `date.locale(name, object)`, `date.locale(object)`, `yuga(value, { locale: object })`, `yuga(value, format, locale)` and the `locale` of a duration, an interval or a rule. It stored the object in its factory's locale table, so other dates of that factory saw it, against the immutable factories. Define a locale of your own with `yuga.define({ locales: { name: object } })` and use it by its name, `date.locale(name)`. `date.locale()` and `date.locale(tag)` are unchanged.
- b5fe854: A duration has `isValid()`, and input it can't read is an invalid duration, not a zero one: `yuga.duration("x")`, an object with a key that isn't a unit, a `NaN` or infinite part or number are invalid (Day.js gives `P0D`, so a typo no longer becomes zero). An invalid duration has `NaN` getters and totals (`hours()`, `asHours()`, `get()`), `"Invalid Duration"` as its `toISOString()` and `format()`, `null` as its `toJSON()` and `toTemporal()`, and an invalid result for `add` and `subtract`, and for a date's `add` and `subtract` of it. The `duration-format` addon's `format()` is `"Invalid Duration"` too (it was zero). `isValid()` narrows like an interval's, `toJSON()` is a `string` after it.

  **Breaking:** `toJSON()` of an invalid duration is `null` (it was `"P0D"`), and `toISOString()` is `"Invalid Duration"`.

- da73230: **Breaking:** the `exact` option of `diff` (`a.diff(b, "month", { exact: true })`, Temporal's calendar arithmetic) moves from core's `diff` to the `precise-diff` addon, so an app that only needs the normal `diff` gets smaller. It now needs `preciseDiff`: install it (`yuga.with(diff, preciseDiff)`, or `preciseDiff` alone, it installs `diff`), and `{ exact: true }` gives the same results as before. Without `preciseDiff` the option is ignored: `diff` returns the normal (Day.js algorithm) difference and doesn't throw. `yuga.DiffOptions.exact` is declared by `precise-diff` too.
- a1b0eb5: **Breaking:** instances no longer expose their internals in the types. The short getters `y`, `M`, `D`, `h`, `m`, `s`, `ms`, `d`, `q` and `w` (fast field reads used by core and addons, `year()`, `month()`... are the API) and the fields `$e`, `$z`, `$l`, `$k`, `$T`, `$v` and `$isYugaClass` are type errors on `yuga(x)` and gone from autocomplete. The constructor from epoch milliseconds is hidden too (`Yuga.create` is public). Runtime is unchanged.

  An addon (or an app) that needs them opts in with a type-only import, which types them as before:

  ```ts
  import type {} from "yugajs/declarations/internal";
  ```

- b203f60: **Breaking:** factories are immutable, so `with` is cached. Nothing changes a factory after it is made, and the setters that did return a new factory instead. The old calls are removed with no aliases.

  | Was                                                                                 | Now                                                                                                                                                                                          |
  | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `yuga.locale("fr")` set the locale of the factory and returned its name             | returns a new factory whose locale is `fr`. `yuga.locale()` still returns the current tag. An unknown locale returns the same factory                                                        |
  | `yuga.locale(object)`, `yuga.locale(name, object)` registered a locale (and set it) | `yuga.define({ locales: { name: object } })`, then `yuga.locale(name)`                                                                                                                       |
  | `yuga.locale(name, object, true)` resolved without setting                          | gone, `yuga.define({ locales })` registers                                                                                                                                                   |
  | `yuga.tz.setDefault(zone)`                                                          | `yuga.tz.default(zone)` returns a new factory with that default time zone (`null` is the system's, an unknown zone returns the same factory). `yuga.tz.default()` returns the zone or `null` |
  | `yuga.chronology(id)` set the chronology and returned it                            | returns a new factory with that chronology. `yuga.chronology()` returns the id. A locale tag with a calendar (`yuga.locale("he-u-ca-hebrew")`) makes a factory with both                     |
  | `yuga.locales`, `yuga.Ls` were writable                                             | read-only views: a name can't be added or replaced                                                                                                                                           |
  - `yuga.define({ locales, calendars })` is the one way to register global data, for every factory. Each addon adds its key to the exported `yuga.Definitions` interface (declaration merging) and handles it when installed: `locales` (`yugajs/addons/locales`) and `calendars` (`yugajs/addons/custom-chronology`). A key whose addon the factory lacks is ignored. It returns `null`. A locale that isn't a full one is merged over the locale of its name, the registered one or the one built from `Intl`: `yuga.define({ locales: { fr: { weekStart: 1 } } })` changes one setting and keeps the rest. `yuga.define` takes the locale types of the factory it's called on.

  - `yuga.locales` and `yuga.Ls` don't take a new or replaced name, nothing else registers a locale. `define` on a factory without the addon that reads its key does nothing, and warns in development.
  - Don't change the hooks (`yuga.$`) of a factory after it is made: `with(addon)` is cached, so it's shared. Install an addon that sets them instead.

- 1e9d259: With the recurrence addon installed too, in either order, a rule has `intervals(from, to)` for its occurrences in a range as intervals of the rule's duration, and `between()` and `intervals()` take an `Interval` as the range.
- fdc9c10: **Breaking:** the input plugins and extensions are merged, and `pluralGetSet` is removed. The old entries are removed with no aliases, so each needs one import and one `with` entry instead of several.

  | Before                                                                                                                                                                                                                               | After                                    |
  | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
  | `arraySupport` from `yugajs/extension/array-support`, `bigIntSupport` from `yugajs/extension/big-int-support`, `objectSupport` from `yugajs/extension/object-support`, `plainDateSupport` from `yugajs/extension/plain-date-support` | `inputs` from `yugajs/addons/inputs`     |
  | `pluralGetSet` from `yugajs/extension/plural-get-set` (`minutes()`, `years(2020)`)                                                                                                                                                   | removed: use `minute()` and `year(2020)` |

  ```ts
  // Before
  import { yuga } from "yugajs";
  import { arraySupport } from "yugajs/extension/array-support";
  import { objectSupport } from "yugajs/extension/object-support";

  yuga.extend(arraySupport);
  yuga.extend(objectSupport);

  // After
  import { yuga as base } from "yugajs";
  import { inputs } from "yugajs/addons/inputs";
  const yuga = base.with(inputs);
  ```

  - `inputs` reads arrays, BigInt values, plain objects, `Temporal.PlainDate` and `Temporal.PlainDateTime`, and sets, adds and subtracts by object (`add({ months: 1, days: 1 })`). A factory with it accepts all of those kinds of input.
  - `pluralGetSet` only added Day.js's plural aliases (`minutes()` for `minute()`), which yuga's API doesn't have. The codemod leaves the plugin with a TODO.
  - The codemod maps the Day.js plugins `arraySupport`, `bigIntSupport` and `objectSupport` to `inputs`.

- 1a637f7: Add the `observable` addon (`yugajs/addons/observable`): `yuga.every(unit, { zone, immediate, signal })` is a source that emits the time at each wall-clock boundary (second to year, DST-aware, no drift), and with the recurrence addon installed `rule.observe()` emits each future occurrence and completes when there are none. Sources work with `subscribe` (a function or an observer, disposable), `for await`, `once()`, `AbortSignal`, RxJS (`Symbol.observable`) and React and Svelte stores (`current`).

  The same addon adds `day.subscribe((next, previous) => …, { deep })`: it calls its subscribers with every new instance a method makes from the instance (`add`, `startOf`, `tz`…), returns a function that unsubscribes (disposable with `using`), and accepts an observer object, so `from(day)` works with RxJS. Instances nobody subscribed to pay nothing.

- 5645686: **Breaking:** `prevBusinessDay()` of the business-days addon is now `previousBusinessDay()`, matching a recurrence's `previous`. `prevBusinessDay` is removed, and the Day.js codemod renames it.
- ca2c164: **Breaking:** members few apps use leave core, and `yuga.with` gets them from addons.

  - The week of the year, `week()` and its setter, is in `yugajs/addons/weeks`. `yuga.$.weekOfYear` and `yuga.$.yearStart` are gone, and the week is no longer cached on the instance.
  - `get("week")` and `set("week", n)` (and `"isoWeek"`, `"weeks"`, `"w"`) need `weeks`: without it they are type errors, `get` is `NaN` and `set` gives an invalid date. The same goes for `set({ week: 3 })`, and a parsed object (`yuga({ week: 3, year: 2024 })`) no longer accepts it in any factory, since it is ignored. `add` and `subtract` still take weeks everywhere.
  - The setter form of `utcOffset(offset, keepLocalTime)` is in `yugajs/addons/setters`, `utcOffset()` stays in core.
  - `unix()`, `toInstant()` and `toPlainDate()` are in the new `yugajs/addons/conversions`. `yuga.unix(seconds)`, `toTemporal()`, `toDate()` and `toString()` stay in core. `toPlainDate()` is the date of the real moment, also in other calendars and for instances with periods that start elsewhere.
  - Without the addons a factory has no such method, in its types either. `periods` keeps the ISO week for instances without periods without installing `weeks`.
  - The `util.inspect` hooks of instances, durations, intervals and recurrences are development only (`process.env.NODE_ENV !== "production"`): production builds drop them, and `console.log` shows the raw object.

- bbb4ccf: The new `recurrenceConflicts` addon (`yugajs/addons/recurrence-conflicts`, it installs `recurrence`) tells whether recurrence rules share time, apart from `recurrence` so apps that only expand rules don't pay for it.

  `rule.conflicts(other)` tells whether two rules share an instant: `{ conflict, decided, at, method }`. `at` is the first shared instant, or the start of the first overlap when the rules have a `duration`. It calculates rules by arithmetic and calendar walks, without generating their occurrences (`method: "calculated"`, `decided` even for rules without an end): yearly, monthly, weekly, daily, hourly, minutely and secondly rules with `INTERVAL`, `BYDAY` (nth weekdays too), `BYMONTH`, `BYMONTHDAY`, `BYYEARDAY`, `BYWEEKNO`, `BYHOUR`, `BYMINUTE`, `BYSECOND` (also as filters of an hourly or faster rule), `BYSETPOS`, `until`, any `count` (`includeStart` too), all-day rules (one calendar day each, without a `duration`), `dates`, `exclude`, durations (of days too) and time zones (the hours around each clock change are resolved on the wall clocks, as `all()` does). A calculation has a work cap: a pair that needs more (a cycle of over 3,200 years without a conflict, too many moments to meet) gives up with `decided: false` and is never generated, so a call can't hang. Pairs of finite rules of at most 32 occurrences, hourly or faster rules with `BYSETPOS`, and rules with `COUNT` and `UNTIL` are generated up to the safety caps (`method: "generated"`, `decided` is `false` when it stopped at them). A calculation ignores the safety caps (`maximumOccurrences`, `maximumIterations`) of the rules.

  `rule.conflicts(rules)` also takes a list and returns an aligned array of results (`results[i]` is `rule.conflicts(rules[i])`), and `yuga.recurrence.conflicts(rules)` returns every pair of a list that conflicts or isn't decided, as `{ a, b, conflict, decided, at, method }` in the order of the list, leaving out the pairs decided not to conflict. A list of more than 100,000 entries gives no results. `conflicts` takes a rule of any factory in its types, with or without more addons. A counted rule with a long repeat cycle is calculated whenever its last occurrence is within 20,000 years of 2100 (or of its start, if that is later).

- 5645686: **Breaking:** `rule.includes(date)` is now `rule.contains(date, unit?)`, the same as `interval.contains`. `includes` is removed. With a unit it tells whether an occurrence is in the same unit as the date, read in the rule's time zone: `rule.contains(date, "day")` is whether the rule occurs on that day, and `"week"` starts on the locale's first day of the week. Without a unit it is an exact match, as `includes` was, but a date without an offset (a string, another wall clock) is read in the rule's time zone, where `includes` read it in the system's: for a 09:00 rule in Tokyo, on a computer in Paris, `includes("2024-01-03T09:00")` was `false` and `contains` is `true`. A date or unit it can't read is `false`. With a `duration`, an occurrence is a window, `[start, start + duration)`: a date inside it is contained, and with a unit so is any window that overlaps the unit, even one that started before it (a 23:00 occurrence of two hours is on the next day too). An all-day rule without a `duration` lasts one calendar day (RFC 5545) in the rule's time zone, so any moment of an occurrence's day is contained. It answers by the rule itself (`count`, `until`, `dates` and `exclude`), not by the occurrences `all()` lists: a daily rule with `count: 150000` contains its 120,000th day, whatever `maximumOccurrences` is.
- 1e9d259: A recurrence rule has a `duration` option for how long each occurrence lasts (milliseconds, an ISO 8601 string such as `"PT1H"`, or a duration), read as `rule.duration()` (`null` when unset or invalid). `toString()` writes it as a `DURATION` line and `yuga.recurrence()` reads it back. An all-day rule without one lasts one calendar day.
- 2652461: Add `rule.humanize()` to recurrence rules. It describes a rule in words, such as "every 2 weeks on Monday and Wednesday at 9:30 AM EST for 10 times". Weekday and month names, ordinals, units, times and dates come from the rule's locale. Pass `{ start: true }` to add the start date and `{ zone: false }` to leave out the time zone. An invalid rule gives "Invalid Recurrence".

  - English has its full sentence built in. Another language reads naturally with its locale pack (`yugajs/locale/recurrence/<tag>`, or `yugajs/locale/<tag>`). Without one the rule is described with what `Intl` gives alone, joined by `·` (Japanese: `"2 週間 · 月曜日、水曜日 · 9:30 · 10×"`), with no English word.
  - A locale of your own translates the phrases in its optional `recurrence` entry (`yuga.RecurrenceWords`): whole phrases with placeholders (`"every {unit}"`), with tables for the plural category, gender and ordinals.

- 5645686: **Breaking:** `rule.occurrences(from?)` is now `rule.iterate(from?)`, the name of the interval addon's lazy generator. `occurrences` is removed.
- 755fa7e: **Breaking:** the options of a recurrence rule are written out, in the options a rule is made from, in `rule.options` and in the types. The RRULE properties are the same: it still reads and writes `FREQ`, `BYSETPOS`, `BYWEEKNO`, `BYDAY=MO,-1FR` and `WKST=MO`. But `toString()` now writes `includeStart`, and the time zone of an all-day rule, as `X-` properties (`X-YUGA-INCLUDE-START`, `X-YUGA-TZID`), which 0.4.0 doesn't read. The old names are removed with no aliases: an old name is an unknown option (ignored), except `freq`, whose absence makes the rule invalid, and an old weekday (`"MO"`, `"2MO"`, a number in an object) is an invalid rule.

  - `freq` is `frequency`
  - `bySetPos` is `byPosition`
  - `byWeekNo` is `byWeekNumber`
  - `maxIterations`, `maxCandidates` and `maxOccurrences` are `maximumIterations`, `maximumCandidates` and `maximumOccurrences`
  - the weekdays of `byDay` and `weekStart`, `"MO"` to `"SU"`, are `"monday"` to `"sunday"` (lowercase only)
  - an nth weekday of `byDay`, `"2MO"` or `"-1FR"`, is `{ weekday: "monday", nth: 2 }` or `{ weekday: "friday", nth: -1 }`. The object form takes a weekday name and `nth` (it was `weekday` as a number, 0 is Sunday, and `n`): a number for `weekday`, or an object with another key (such as the old `n`), is an invalid rule

  `rule.options.byDay` and `rule.options.weekStart` read the same way, and `RecurrenceWeekday` is the names.

- be1c2a4: Recurrence rules recur in other calendars: RFC 7529's `RSCALE` and `SKIP`, through the calendars of `yugajs/addons/chronology` and `custom-chronology`. `calendar` is a chronology id (any case, with the CLDR aliases: `"hebrew"`, `"islamicc"`, `"gregorian"`) and `skip` is `"omit"` (the default), `"backward"` or `"forward"`; in text, `RSCALE=HEBREW;SKIP=FORWARD`. `byMonth`, `byMonthDay`, `byYearDay` and the nth weekday of `byDay` are then the calendar's, read in the rule's time zone; the start, `until` and the occurrences stay Gregorian instants. A leap month is `{ month: 5, leap: true }` in `byMonth` (`5L` in text, written back the same): a plain `5` is the regular month only. `skip` moves a date the calendar doesn't have (the 30th of a 29-day month, a leap month in a common year) to the previous or next valid one (`SKIP=FORWARD` moves a missing `12L` to the first month of the next year, `BACKWARD` to the regular 12). A month of `byMonth` moves in a yearly rule only, a day of `byMonthDay` in a yearly or monthly one (a day moved forward can be the first of the next month, or year, and is an occurrence when it is the start); weekly and faster rules only keep the days the calendar has, and a day counted from the end that the month lacks (`-31` in a month of 30 days) is always left out. Months are numbered by their month code: 1 to 12 everywhere, 13 and leap months only in calendars that have them (Hebrew's only leap month is `5L`, Chinese and Dangi have one after any of 1 to 12, Ethiopic and Coptic have a 13th month), any other is an invalid rule, and `{ month: 5, leap: false }` is the plain 5. `byYearDay` counts in the calendar's year (up to 390). Without `calendar`, `skip` is ignored, and invalid in a strict rule. A calendar the addon doesn't have is an invalid rule (`"gregorian"` always works), `byWeekNumber` is invalid in a calendar other than Gregorian, and `conflicts` generates the rules in another calendar. `options.calendar` and `options.skip` are readable and `toString()` writes them back. `humanize()` names the months the way the calendar and the locale write them (`RSCALE=HEBREW;BYMONTH=5L` reads "in Adar I") and describes `SKIP`.
- 061db52: `yuga.recurrence(text, start?, strict?)` and `yuga.recurrence(options, start?, strict?)` read strictly with `true`, as `yuga(text, format, strict)` does: a rule that deviates from RFC 5545 is invalid (`isValid()` is `false`) instead of being read leniently. It rejects a date `UNTIL` with a `DTSTART` that has a time, an `UNTIL` that isn't in UTC when the `DTSTART` has a `TZID`, `BYWEEKNO`, `BYYEARDAY`, `BYMONTHDAY`, an nth weekday or `BYSETPOS` where RFC 5545 doesn't allow it, a rule part twice, whitespace, no `DTSTART`, a `TZID` on a UTC time or a date, a `VALUE` that isn't the form of its value (a date needs `VALUE=DATE`), a date that doesn't exist, and a `DURATION` that isn't an RFC 5545 one. It checks the `X-YUGA-` lines too (once each, no whitespace, `X-YUGA-TZID` only on an all-day rule) and reads a second 60 as the next minute. A strict rule stays strict through `with`, `tz` and `locale`. Without it nothing changes.
- 90af88c: **Breaking:** two names now say what they do, with no aliases.

  The dates a recurrence rule leaves out are `exclude`, not `except`. An "exception" can also be an occurrence that was moved or changed, which these are not. iCalendar text is the same, still `EXDATE`.

  The `shift` plugin of 0.4.0 is the `periods` addon: it moves no date, it sets where years, months, weeks and days start.

  | Before                                  | After                                   |
  | --------------------------------------- | --------------------------------------- |
  | `except`, the option of a rule          | `exclude`                               |
  | `rule.options.except`                   | `rule.options.exclude`                  |
  | `yugajs/plugin/shift`, `shift`          | `yugajs/addons/periods`, `periods`      |
  | `yuga.shifted(date, { year: "04-06" })` | `yuga.periods(date, { year: "04-06" })` |
  | `yuga.Shifts`, the type                 | `yuga.Periods`                          |
  | `instance.unshift()`                    | `instance.withoutPeriods()`             |

  To migrate, rename them as in the table.

- bce0bb6: Every engine can print the same, CLDR text with opt-in **locale packs**: month and weekday names, date templates, day periods, relative time, duration text, date ranges and rule descriptions. Everything works without them, in every locale: the text is then the engine's own, and engines differ (Safari's Apple data, older ICU). A pack is a fix for that, and an app pays only for the ones it imports.

  `yuga.locale(pack)` returns a factory that has the pack and whose locale is its tag:

  ```ts
  import { yuga as base } from "yugajs";
  import { format } from "yugajs/addons";
  import fr from "yugajs/locale/fr";

  const yuga = base.with(format).locale(fr);

  yuga("2024-05-15").format("dddd D MMMM"); // "mercredi 15 mai"
  ```

  - `yugajs/locale/<tag>` holds every pack of a tag. `yuga.locale(await import("yugajs/locale/fr"))` loads it lazily, the app chooses its own split points.
  - One kind at a time, `yugajs/locale/<kind>/<tag>` (`words`, `duration`, `range` for `formatRange` of intervals, `recurrence` for `humanize()` of rules), passed as an array: `yuga.locale("fr", [frRange, frRecurrence])`.
  - Packs belong to factories and are inherited through `with`, `locale`, `tz.default` and `chronology`. A pack for an addon the factory doesn't have is ignored, nothing throws.
  - `yuga("2024-05-15").locale("fr")` uses its factory's packs; in development it warns once when that factory has none for a language that has them.
  - A pack also serves the other tags of its locale: an alias (`iw` for `he`) and a language with its default script or region written out (`az-Latn`, `ru-RU`). A tag with packs of its own uses those (`es`, `es-ES`), and a region that differs (`de-AT`, `ar-EG`) keeps the engine's text. A tag with a Unicode extension (`ru-u-nu-latn`) uses the packs of the tag without it. Where the extension changes the text, the engine writes it: names holding digits and, unless it's `latn`, date ranges under `nu`; templates and date ranges with an hour under `hc`.
  - A pack also serves the tags it lists in `serves`: `pt-PT`'s names are `pt-AO`'s, `en-001`'s are `en-AU`'s, and an engine without such a region's data formats it as that parent. A hand-written pack of a parent serves a child only when it lists it.
  - Names and templates you register with `yuga.define` under a name (`he`) win over a pack's for that name (not for `he-u-nu-latn`), before or after the factory is used. With a partial locale the rest still comes from the pack, each of `formats` on its own, except what is read from a name you registered (`dd`, month names in a date).

- 0eb9a2b: **Breaking:** the system time zone is read once, on first use, and a change of `process.env.TZ` at runtime is no longer supported (Day.js and Luxon follow it). Fields and wall-clock conversions of instances in the system time zone come from the cached zone, not from `Date`, so they are faster to create and read, and so are month, year and DST-day arithmetic.

  Not everything follows the cached zone: `toDate()` is a `Date`, and `toString()` of the `zone-names` addon (`toDate().toString()`) and the strings the `lenient-parse` addon leaves to `Date` (`"January 1, 2024 12:00"`) still read the live zone. After a change of `TZ` at runtime, results can mix the old and the new zone. Set `TZ` before the process starts, or use `.tz(zone)` for a time zone that changes.

  A system time zone `Temporal` doesn't know (a malformed `TZ`) or reads differently from `Date` (a fixed `TZ` such as `EST5`, which `Temporal` reads as UTC) has its offsets and wall clocks read from `Date`, so they stay right in every epoch, with daylight saving time and the seconds of local mean time: fields, wall-clock conversions, `startOf` and `endOf` (the hour, minute and second at a 30-minute daylight saving change too), `offsetName()`, `diff`, `toTemporal()` and the `chronology` addon all follow the offset `Date` has at the instant (except the `chronology` addon's `startOf` and `endOf` of a month, quarter or year in a calendar it has no rules or lunar table for, which take the instant's offset to the bound). What is built as a `Temporal` value gets that offset as a fixed time zone (`"-04:00"`, to the minute) at the instant, but `yuga.tz.guess()`, `tz()` and the interval addon's `formatRange` and `tz()` give the offset `Date` has now, not at the instant, so a `Temporal` result across a daylight saving change (`preciseDiff` with a smallest unit above the millisecond, and the recurrence, periods and interval addons) is right when its instants share an offset. `offsetName()` is then `GMT-4`, the name of an offset (`Date` has no zone names). The bounds of an hour, minute or second in the repeated hour of a fall back of a whole unit (the first 01:30 of New York's 2024-11-03) end at the end of the second one: `endOf('hour' | 'minute' | 'second')` ends one unit late there, `startOf` is right.

  For such a time zone, precise-diff and the recurrence, periods and interval addons are exact only when both instants share an offset: across a daylight saving change they can differ from a named zone. A stretch is taken to keep one offset when `Date` has the same offset at an instant and a day either side, so two changes within two days that cancel out are missed.

- 3631756: **Breaking:** types follow each factory, there is no global augmentation any more. `yuga.with(recurrence)` has the types of recurrence, and `yuga` without it doesn't, so a method of an addon you didn't install is a type error instead of a runtime one.

  - `Yuga`, `Factory`, `Recurrence`, `Duration`, `Interval` and `Locale` take the ids of the addons a factory has (`Yuga<"recurrence" | "interval">`), and what returns an instance returns the factory's own type through any chain. With no argument they are core's (`Yuga` is a plain instance). You rarely write the argument, the factory from `with` has it.
  - Fields addons add to core's types follow the factory too: a locale's `relativeTime`, `calendar`, `formats` and the like, `yuga.$` helpers, and what `yuga()` parses (`yuga([2024])` needs `inputs`). Locales are still shared by every factory at runtime, only their types follow.
  - Addon authors: `defineAddon<Config, "id">` and register the types in `AddonKinds` instead of augmenting `Yuga`, `Factory`, `Locale` and the like. An entry is keyed by the addon's id and has one object per kind it extends (`Yuga`, `Factory`, `Recurrence`, `Duration`, `Interval`, `Value`, `Options`, `Locale`, `Utils`, `Input`), which can name the factory's types with the ids it is given.
  - The new `augment` addon has `yuga.augment({ key: fn }, { quiet: true })`, an escape hatch for a local fix before a patched release. It changes core's class and, through it, every factory made after `augment` was installed. Each function is `(Class, factory) => void`, run in key order; addons can't be passed. A key is applied once (hot reload is safe). In development it warns once for each key (`quiet`: `true`, or the keys to silence), and once when factories made before it was installed exist, as it doesn't reach them. A function that throws is reported and never throws out of `augment`.

- b3ed321: **Breaking:** installing an addon returns a new factory and leaves the one it was called on unchanged. `yuga.extend` and `yuga.plug` are removed (no aliases), use `with`.

  ```diff
  - yuga.extend(isToday);
  - yuga.plug(minMax);
  - yuga.plug(recurrence);
  + import { yuga as base } from "yugajs";
  + import { isToday, minMax, recurrence } from "yugajs/addons";
  + export const yuga = base.with(isToday, minMax, recurrence);
  ```

  - `yuga.with(a, b, c)` and `yuga.with(a).with(b)` both work. `yuga.with([relativeTime, config], format)` gives the addon its config as a tuple (each tuple's config is checked against its addon's config type, a bare object among the addons is a type error, and throws), and the same config object (`===`) on a factory that has it returns that factory. A new config replaces the old one in the new factory only.
  - Every factory has its own settings (the current locale, default time zone and default chronology, copied when it is made), hooks, format tokens, and its own `Duration` and `Recurrence` classes, so what an addon adds to them never reaches another factory. `isDuration`, `isInterval` and `isRecurrence` are true for the values of any factory. Time zone data and the registered locales are shared by all factories.
  - `yuga.with(a)` on a factory that has `a` with a config makes a child with the default config.
  - `with` types any number of addons and tuples, and `with(addon)` is cached by factory and addon: `base.with(addon) === base.with(addon)`. An addon that throws when it's installed throws to the caller of `with`, and the factory it was called on is left as it was.
  - An addon can list `dependencies`: `with` installs the missing ones first, with their default config (`durationFormat`, `interval` and `preciseDiff` need `duration`).
  - Instances of different factories compare, and `isYuga` is true for all of them. What a factory returns belongs to that factory, `yuga(instance)` moves an instance into it.
  - Addons are made with `defineAddon((config, Class, factory) => { ... })`, exported from `yugajs` along with the `Addon` type. It replaces `defineExtension` and `definePlugin`. An addon that is an extension keeps its `Class` first, one that was a plugin swaps its arguments: `(config, factory, Class)` is now `(config, Class, factory)`.
  - Types follow: an instance, duration, interval or rule of a factory with fewer addons isn't assignable to the type of one with more (`Yuga<"format">`), the other way is. The methods that take another interval, rule or duration (`overlaps`, `union`, `add` and the others) accept one of any factory.

</details>

### Patch Changes

<details>
<summary>15 changes</summary>

- 5db8991: The types of the addons now accept exactly the calls that work.

  - `preciseDiff`'s `largest` and `smallest` no longer take the quarter, which Temporal doesn't have (`yuga.PreciseUnit`).
  - `recurrence`'s `frequency` takes only the frequencies and units a rule reads (`"quarter"`, `"millisecond"` and `"D"` are type errors, they made an invalid rule), and `duration` takes milliseconds, ISO 8601 text (`"PT1H30M"`), an object of weeks to milliseconds or a duration, instead of any string or object.
  - With the `inputs` addon, `recurrence`'s `start`, `until`, `dates` and `exclude` take what `inputs` parses (`until: [2024, 5, 1]`).
  - **Breaking:** `"islamic"` and `"islamic-rgsa"` are no longer chronology ids: no engine's Temporal reads them, and they were ignored (the ISO calendar).
  - `Locale.formats` is keyed by `LT`, `LTS`, `L`, `LL`, `LLL`, `LLLL`, `l`, `ll`, `lll` and `llll` (`yuga.LocalizedFormatKey`).

- 86bbc61: In the chronology addon, setting a date in the earliest month of the range (`set("date", …)` near -8.64e15) is now valid wherever the result is within the range, in every calendar, Chinese and Dangi included. It was invalid there before, while a large value that moved the date far from the end was valid.
- 21dbc44: Core's types now match what core does: each call type-checks exactly when it works. **Breaking, types only:**

  - `format` and `strict` are no longer options of `yuga(parsable, options)`, and the format calls (`yuga(text, format, locale?, strict?)`, `yuga.tz(text, format, zone)` and `yuga.utc(text, format?, locale?, strict?)`) are no longer core's. They did nothing without `customParseFormat` (the date was invalid). They are typed by `yugajs/addons/custom-parse-format`, and with it every one of those calls type-checks as before, `yuga.tz` now takes a list of formats like the others.
  - Units take every spelling that works in upper case too (`"H"`, `"S"`, `"W"`, `"Y"`, `"MS"`, `"MONTHS"`, `"ISOWEEK"`), the types list lower, Capitalized and UPPER case spellings and the runtime takes any case. The week spellings are still gated by the `weeks` addon in `get` and `set`.
  - `add` and `subtract` take a `bigint`, in core and in `yugajs/addons/inputs`.
  - `instance.constructor` is typed as the class, so `instance.constructor.f` (the way back to the factory) is no longer an error.
  - `yuga.$.handlers` is typed by constructor: the `add` and `set` handlers of a constructor get its instances as the value, not `never`.
  - `yuga.$.number` takes a number, bigint, string, `null`, `undefined` or something with a `valueOf` that returns a number (a duration, an instance), not any object.
  - `Fields.Values` of `yugajs/declarations/internal` has no `w` (it is a getter only the `weeks` addon adds, and is `number | undefined` there), and the `static $`, `s` and `a` of the exported `Yuga` class are no longer in the published types (`f` stays).
  - The published types reference TypeScript's `esnext.temporal` lib, so an app on `lib: ["ES2022"]` no longer gets "Cannot find namespace 'Temporal'" (or `any` with `skipLibCheck`). The README says which `lib` to use.

- 35134da: `duration.toTemporal()` (and so `toLocaleString`) splits the milliseconds' fraction into microseconds and nanoseconds in whole nanoseconds, so a number like `8572678.37` is `678 ms, 370 µs` and not `369 µs, 1000 ns`.
- 69d3d89: `toString()` writes `includeStart` as the experimental line `X-YUGA-INCLUDE-START:TRUE` (nothing when it is `false`), and `yuga.recurrence(text)` reads it back, so a rule's own text keeps its start as an occurrence. Other readers skip the line.
- 70eb6df: `interval.count("hour")` counts wall-clock hours in zones with a transition off the hour (Chatham, Lord Howe): the second pass of a repeated hour counts again, as in New York.
- 0befb82: Faster, with no change in behavior:

  - Local date and date-time strings (`YYYY-MM-DD`, `YYYY-MM-DD HH:mm`, `YYYY-MM-DDTHH:mm:ss.SSS`) are read by position instead of by a regex.
  - `format`, `toUTCString` and `add` and `subtract` of an invalid instance (which now return the same instance, as `set` does).
  - The unit getters (`hour()`, `month()`, `year()`) stay fast after their setter has run.
  - Parsing a recurrence rule, its `next`, and reading an invalid one.
  - `yuga.interval` from an ISO 8601 string.

- 803fb76: In development, `yuga.locale(tag)` and `.locale(tag)` now log a `console.warn` the first time a tag is refused because 512 locales were already built out of `Intl`. Register the locales you need with `yuga.define({ locales: { name: object } })`. Production builds don't include the warning.
- 1dbb1c4: `preciseDiff` gives the same duration for an instance in another time zone as for one in the first instance's zone when a DST fall back lies between them.
- 061db52: `toString()` of an all-day rule writes its time zone, UTC too, as an `X-YUGA-TZID:…` line, with `DTSTART;VALUE=DATE:…` and no `TZID`, since RFC 5545 has no `TZID` on a date. The days now read back the same in any system time zone (an all-day rule in UTC was read in the system's). `yuga.recurrence` reads `X-YUGA-TZID`, and still reads the earlier `DTSTART;VALUE=DATE;TZID=…` form, but not in strict mode.
- fe94667: The recurrence addon reads a string (or any wall-clock value) in the `dates`, `exclude` and `until` options in the rule's time zone, the start's, as RFC 5545 reads `RDATE`, `EXDATE` and `UNTIL`, not in the system's. A yuga instance, `Date`, number or string with an offset keeps its moment.

  **Breaking:** the queries do the same: `next`, `previous`, `between`, `iterate(from)` and the interval addon's `intervals` read such a date in the rule's time zone, as `contains` does (in 0.4.0, in the system's). For a 09:00 rule in Tokyo, on a computer in Paris, `next("2024-01-03T08:00")` was 4 January and is now 3 January, and the occurrences are in the rule's time zone as before. Give the date an offset, or pass an instance, to keep a moment.

  `next()` and `previous()` are no longer stopped by `maximumOccurrences`, which caps the lists and counts (`all()`, `between()`, `count()`): in 0.4.0, past that many occurrences of a rule, `next()` was `null` and `previous()` gave the last one under it.

- 9caf826: `rule.between()` and `rule.previous()` of an hourly, minutely or secondly recurrence rule now agree with `all()` around a clock change: they include the occurrences a forward change moves (of any length, such as Samoa's skipped day), and `previous()` no longer returns a time that the list leaves out, in the hour after a forward change or the repeated hour of a backward one.
- 93cc4df: Engines with `temporal-polyfill`: locales built from a language tag no longer throw on week methods where `Intl.Locale#getWeekInfo` is missing (Node.js 20 and 22 read the `weekInfo` getter, an engine with neither starts weeks on Monday with a Saturday and Sunday weekend and warns in development), and the chronology addon warns in development when `Temporal` lacks a calendar, which needs `temporal-polyfill/full/global`.
- 3206eb2: Results are the same across engines in more places, with no pack needed:

  - Bengali, Marathi and Urdu of India write their own digits, and Swiss French writes its decimal comma in `format` and in `toLocaleString` of durations.
  - `diff` of the Chinese and Dangi calendars at the ends of the range of dates is a finite number in Safari, it was `NaN`.
  - A relative time or a duration without a suffix keeps the order of the number and the unit that the engine gives (Hausa wrote `" 14ranaku"` and now writes `"ranaku 14"`, the same for Swahili, Yoruba and other languages that write the unit first).
  - `toLocaleString` of durations no longer has the isolate characters Apple adds.
  - Korean long dates have the unpadded month CLDR writes (`2024년 5월 15일`, it was `2024년 05 15일`).

- e66ad33: Parsing a date together with a week (`ww`, `w`) that doesn't contain it now gives an invalid date instead of letting the week win. A month with a week and no day reads the first day of the month in that week. `yuga.$.parseTokens` handlers get a fifth argument, `read`: the values the format itself read.

</details>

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
