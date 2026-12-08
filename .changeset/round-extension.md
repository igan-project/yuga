---
"yugajs": minor
---

New `yugajs/extension/round` adds `round`, `floor` and `ceil` to a unit or to an increment of a unit: `yuga("2024-05-15T10:07:30").round(15, "minute")` is 10:15, `ceil(15, "minute")` is the next quarter hour, and `floor("day")` is `startOf("day")`. The methods are Day.js's `dayjs-plugin-round`'s and the arguments Moment.js's `moment-round`'s (`round(15, "minutes", "ceil")` works too), the results Temporal's `ZonedDateTime#round`'s: units shorter than a day round the wall clock in the instance's time zone across DST changes, and the increment must divide the next larger unit (15 minutes, 6 hours), anything else is a `RangeError`. Days, weeks, months, quarters and years round to the nearer start of the unit by elapsed time (a DST day is 23 or 25 hours long). Away from a transition it is plain arithmetic, about 6 times as fast as Temporal's `round`.
