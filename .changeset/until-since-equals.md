---
"yugajs": minor
---

Three new methods, with `Temporal`'s names and results.

- `a.equals(b)` is whether two dates are the same moment (to the nanosecond), in the same time zone and of the same calendar. `isSame` still compares the moment only. A `Temporal.ZonedDateTime` can be given, its calendar is compared too.
- `a.until(b)` and `a.since(b)`, in `yugajs/addons/duration`, give the time between two dates as a duration: hours and smaller by default, or years, months and so on with `largestUnit`, rounded with `smallestUnit`, `roundingMode` and `roundingIncrement`. `until` is positive when `b` is later, the opposite sign of `diff`. Nothing throws: where `Temporal` does, the duration is invalid.
