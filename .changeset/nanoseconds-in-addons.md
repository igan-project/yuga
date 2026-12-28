---
"yugajs": minor
---

The addons keep microseconds and nanoseconds too. Setters and `set` (with `microsecond` and `nanosecond`, and the new `microsecond(value)` and `nanosecond(value)`), another calendar or periods, `toInstant`, `parseZone`, `Temporal.PlainDateTime` and object input, and `round`, `floor` and `ceil` keep them. A duration takes microseconds and nanoseconds, and adding or subtracting it moves a date by exactly that much.

`format` and custom parse formats read and write 4 to 9 digits of a second's fraction (`SSSS` to `SSSSSSSSS`). **Breaking:** `format("SSSS")` used to write the milliseconds followed by `S`.
