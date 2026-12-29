---
"yugajs": minor
---

**Breaking:** the fields of durations, intervals and rules are read-only properties.

| Before                                                    | After                                                                              |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `duration.years()` to `duration.milliseconds()`           | `duration.years` to `duration.milliseconds`, and new `microseconds`, `nanoseconds` |
| `duration.locale()`, `interval.locale()`, `rule.locale()` | `localeName`                                                                       |
| `interval.length()`                                       | `interval.length` (milliseconds)                                                   |
| `interval.length("day")`                                  | `end.diff(start, "day")`                                                           |
| `interval.duration()`, `interval.tz()`                    | `interval.duration`, `interval.timeZoneId`                                         |
| `rule.count()`                                            | `rule.count`                                                                       |

Below a second a duration splits as Temporal's does: 1.5 ms is `milliseconds` 1 and `microseconds` 500. `get("us")` and `get("ns")` do the same. `as(unit)` and `asDays()` and the like are still methods.
