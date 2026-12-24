---
"yugajs": minor
---

Breaking: two names now say what they do, with no aliases (#605).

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

To migrate, rename them as in the table. The codemod converts Day.js code, which has none of these names.
