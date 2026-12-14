---
"yugajs": minor
---

**Breaking:** yugajs never throws, hangs or runs out of memory on bad input. Where it threw, it now returns a value: an invalid instance (or duration, interval or rule) for the methods that return one, `NaN` for numbers, `"Invalid Date"` for strings, `false` for predicates and `[]` or `null` for lists and searches.

- `toTemporal()`, `toInstant()` and `toPlainDate()` are `null` for an invalid instance, and so is a duration's `toTemporal()` when Temporal can't hold it. `toISOString()` is `"Invalid Date"`.
- `isValid()` is a type guard: on an instance it narrows to `yuga.Yuga.Valid`, whose `toTemporal()`, `toInstant()`, `toPlainDate()` and `toJSON()` aren't `null`, and on an interval or a rule to `Interval.Valid` and `Recurrence.Valid` (`toJSON()` a string, an interval's `start` and `end` valid).
- An unknown time zone (`tz`, `yuga.tz`, `{ zone }`) is an invalid instance, `yuga.tz.setDefault` ignores it, and `chronology(id)`, `yuga.chronology(id)` and the config's `chronology` ignore an unknown calendar.
- One rule for units everywhere: an unknown unit is an invalid instance, `NaN`, `false` or `[]` (`add(1, "foo")` added milliseconds, `isBetween` and interval's `count` used other units), a missing one is the method's default, and `"isoWeek"` is a week that starts on Monday. A unit is a string: an array or an object that reads as one (`["day"]`, Day.js reads its `String`) is unknown. The units an extension adds (fiscal's `"fiscalYear"`) still work in `isBetween` and interval's `count`. A business-days config with a weekday that isn't an integer from 0 to 6 (`1.5`, `Infinity`) ignores it, and `businessAdd` with a holidays function over more than 100,000 days is invalid. relative-time's thresholds take any key the locale has words for (a locale's `ww` for weeks, `Intl`'s weeks), and a step's unknown unit makes the words invalid.
- A locale that isn't one (`locale(1)`, `locale("x", {})`) keeps the current locale and registers nothing; `updateLocale` ignores an update that leaves no locale.
- An API with no value to return gives `null`, never `undefined`: `yuga.$.unit(name)` for an unknown unit, `yuga.$.formatToken` when it replaced no token, `yuga.locale(name, undefined, true)` for an unknown locale, `localeData().longDateFormat(token)` for an unknown token and `yuga.updateLocale` for a locale that isn't loaded (Day.js returns `undefined`) were `undefined`. `=== undefined` checks of them need `== null`. The time zone `undefined` (the system's) and the hooks on `yuga.$` that answer `undefined` for "not handled" stay as they are.
- Values that aren't numbers go through `yuga.$.number` (new): a bigint is its number, anything `Number` throws for is `NaN`.
- Unbounded work is capped: interval `splitBy` and `divideEqually` make at most 100,000 parts, recurrence `between` returns at most `maxOccurrences` and its caps are at most twice their defaults, duration-format's precision is at most 100.
- Interval's `formatRange` writes dates ICU can't write in the instance's calendar (Chinese ones past the year 80,000 in V8) in the Gregorian calendar, it threw.
- `tz(zone, true)` keeps the instance's offset in a repeated hour (the earlier one was always picked).
- `fquarter(startMonth)` is 0-based like every other month (moment-fquarter's `4` is `3`).
- `preciseDiff` counts back from the later date at the end of the range (it was invalid there), and its duration is in the instance's locale.
- Recurrence moves an occurrence in a skipped hour forward by the gap (RFC 5545 §3.3.5), it was left out.
