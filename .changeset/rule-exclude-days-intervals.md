---
"yugajs": minor
---

**Breaking:** in a recurrence rule, a date without a time in `exclude` (`"2027-03-16"`, a `plainDate`, iCalendar `EXDATE;VALUE=DATE`) skips every occurrence that starts on that day in the rule's time zone. It used to mean midnight. To remove only the occurrence at midnight, write the time: `"2027-03-16 00:00"`.

**Breaking:** `until` as a date without a time (`"2027-03-16"` or a `plainDate`) includes that whole day, with `strict` too. It used to end at midnight. For the old end, give the time: `until: "2027-03-16 00:00"`. Reading iCalendar with `strict` now takes a date-only `UNTIL` on a rule with a time, as reading without it does.

`exclude` takes intervals with the `interval` addon: every occurrence that starts in one is skipped, its end excluded. `rule.options.exclude` can then hold days as `"2027-03-16"` and intervals, so its type includes `string`. `toString()` writes each skipped occurrence as an `EXDATE`; a rule with more than 1,000,000 of them is written as `"Invalid Recurrence"`. In development, an excluded time that is no occurrence, on a day that has one, logs a warning.
