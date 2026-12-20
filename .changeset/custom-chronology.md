---
"yugajs": minor
---

New extension `yugajs/extension/custom-chronology`: it registers calendars that `Temporal` and `Intl` don't know (a fiscal 4-4-5 calendar, the Jalali calendar, a historical one). A calendar is a few functions (`fieldsOf`, `isoOf`, `addMonths`, `daysInMonth`, `monthsInYear`, and optional `names` and `inLeapYear`), and a registered id works as a built-in one in `chronology()`, the `chronology` of a config, `format`, `add`, `startOf`, `endOf`, `diff`, `set`, `daysInMonth()`, `dayOfYear()` and `isLeapYear()`. A function that throws or returns a value that isn't a date makes the instance invalid, it never throws. Its ids join `yuga.Chronology` through declaration merging of `Chronologies`. The chronology extension finds them through two new hooks of `yuga.$.calendar`, `known` (whether a calendar id is valid although `Intl` doesn't know it) and `names` (the name of an instance's month or era).
