---
"yugajs": minor
---

New `yugajs/plugin/shift` for years, months, days and weeks that start somewhere other than the calendar's boundaries, and the unreleased `yugajs/extension/fiscal` it replaces is removed (it was never published).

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
