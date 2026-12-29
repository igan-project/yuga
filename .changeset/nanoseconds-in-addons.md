---
"yugajs": minor
---

The addons keep microseconds and nanoseconds too.

- Setters and `set` keep them, with the new `microsecond(value)` and `nanosecond(value)`. An object given to `add` or `subtract` takes `microsecond` and `nanosecond` keys. So do another calendar or periods, `toInstant`, `parseZone`, `Temporal.PlainDateTime` and object input.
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
