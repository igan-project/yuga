---
"yugajs": minor
---

**Breaking:** members few apps use leave core, and `yuga.with` gets them from addons.

- The week of the year, `week()` and its setter, is in `yugajs/addons/weeks`. `yuga.$.weekOfYear` and `yuga.$.yearStart` are gone, and the week is no longer cached on the instance.
- `get("week")` and `set("week", n)` (and `"isoWeek"`, `"weeks"`, `"w"`) need `weeks`: without it they are type errors, `get` is `NaN` and `set` gives an invalid date. The same goes for `set({ week: 3 })`, and a parsed object (`yuga({ week: 3, year: 2024 })`) no longer accepts it in any factory, since it is ignored. `add` and `subtract` still take weeks everywhere.
- The setter form of `utcOffset(offset, keepLocalTime)` is in `yugajs/addons/setters`, `utcOffset()` stays in core.
- `unix()`, `toInstant()` and `toPlainDate()` are in the new `yugajs/addons/conversions`. `yuga.unix(seconds)`, `toTemporal()`, `toDate()` and `toString()` stay in core. `toPlainDate()` is the date of the real moment, also in other calendars and for instances with periods that start elsewhere.
- Without the addons a factory has no such method, in its types either. `periods` keeps the ISO week for instances without periods without installing `weeks`.
- The `util.inspect` hooks of instances, durations, intervals and recurrences are development only (`process.env.NODE_ENV !== "production"`): production builds drop them, and `console.log` shows the raw object.
