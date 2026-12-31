---
"yugajs": minor
---

**Breaking:** in a recurrence rule, a date without a time in `exclude` (`"2027-03-16"`, a `plainDate`, iCalendar `EXDATE;VALUE=DATE`) skips every occurrence that starts on that day in the rule's time zone. It used to mean midnight. To remove only the occurrence at midnight, write the time: `"2027-03-16 00:00"`.

**Breaking:** `until` as a `plainDate` includes that whole day. It used to end at midnight. For the old end, give the time: `until: "2027-03-16 00:00"`.

`exclude` takes intervals with the `interval` addon: every occurrence that starts in one is skipped, its end excluded. `toString()` writes each skipped occurrence as an `EXDATE`; a rule that would need more than 100,000 is written as `"Invalid Recurrence"` (`toJSON()` gives `null`). `rule.options.exclude` can then hold intervals. In development, an excluded time that is no occurrence, on a day that has one, logs a warning.
