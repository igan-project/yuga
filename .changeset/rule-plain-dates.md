---
"yugajs": minor
---

**Breaking:** an all-day recurrence rule gives dates (`plainDate`), and a rule can repeat at a floating time (`plainDateTime`). Before, both were instances in a time zone, so converting an all-day occurrence to another zone could move it to the day before.

```ts
const birthday = yuga.recurrence({
  frequency: "yearly",
  start: yuga.tz("2024-05-10", "Asia/Jerusalem"),
  allDay: true,
});

// Before: an instance, 2025-05-09 17:00 in New York
// After: the date 2025-05-10, the same everywhere
birthday.next("2025-01-01");
```

`rule.kind` is `"zoned"`, `"date"` or `"date-time"` and narrows the rule's type. A rule read from text, or with `allDay` as a `boolean`, can be any of the three.

What changes in code:

- The occurrences and dates of `options` of a date or date-time rule have no `format`, `toDate` or time zone. `yuga.tz(String(day), zone)` gives an instance.
- `timeZoneId` is `null` for these rules, `utc`, `local` and `tz` return a date rule as it is, and `tz` gives a date-time rule a zone at the same clock times.
- They have no `intervals`.
- An ordinary date given to such a rule is read as the clock it shows, a `with({ start })` included. A moment (a `Temporal.Instant`, text with a `Z`, a number) is read by the clock `yuga()` shows for it. `conflicts` reads these rules in the other rule's time zone.
- Text whose `DTSTART` has no `TZID` or `Z` is a floating rule, not one in the default time zone. Add a `TZID`, or call `rule.tz(zone)`. Text that an earlier version wrote for a rule in the system's zone without a default zone reads this way too.
- A rule in the system's zone is always written with `X-YUGA-LOCAL:TRUE`, so it isn't read back as a floating rule. Other calendar apps ignore the line.
- All-day rules are written without `X-YUGA-TZID`, and it is ignored when read.
- The annotation `yuga.Recurrence<Ids>` means a rule of any kind, `yuga.Recurrence<Ids, "zoned">` one with a time zone.
- The recurrence addon installs the `plain` addon. An addon that lists recurrence in its `dependencies` names `"plain"` among its ids too.
