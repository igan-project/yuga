---
"yugajs": minor
---

Breaking: members few apps use leave core, and `yuga.with` gets them from addons.

- The week of the year, `week()` and its setter, is in `yugajs/addons/weeks`. `yuga.$.weekOfYear` and `yuga.$.yearStart` are gone, the function lives in one shared chunk (`dist/week-year-*.js`) that `weeks`, `advanced-format` and `periods` import. The week is no longer cached on the instance (the `$w` field is gone): reading it again on the same instance recomputes it (about a third slower in a loop on one instance, 2.05M to 1.38M ops/s for 100 reads), a read on a new instance is the same speed as before (292K and 296K ops/s).
- `get("week")` and `set("week", n)` need `weeks`: without it `get` is `NaN` and `set` gives an invalid date.
- The setter form of `utcOffset(offset, keepLocalTime)` is in `yugajs/addons/setters`, `utcOffset()` stays in core.
- `unix()`, `toInstant()` and `toPlainDate()` are in the new `yugajs/addons/conversions`. `yuga.unix(seconds)`, `toTemporal()`, `toDate()` and `toString()` stay in core. `toPlainDate()` is the date of the real moment, also in other calendars and for instances with periods that start elsewhere.
- Without the addons a factory has no such method, in its types either. `periods` keeps the ISO week for instances without periods without installing `weeks`.
- The `util.inspect` hooks of instances, durations, intervals and recurrences are development only (`process.env.NODE_ENV !== "production"`): production builds drop them, and `console.log` shows the raw object.
