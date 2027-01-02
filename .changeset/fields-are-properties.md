---
"yugajs": minor
---

**Breaking:** fields are read-only properties, and `set()` is the only way to change them.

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
