---
"yugajs": minor
---

**Breaking:** an ISO 8601 date or time that doesn't exist is now invalid, with and without an offset, where it was read as another date: month `00` or `13`, day `00` or past the end of its month (`2026-02-30`), hour `24` and up, minute `60` and up, second `61` and up (a leap second, `:60`, is still read as `:59`). An offset past `+23:59` or `-23:59` is invalid too (`2024-05-15 10:20+24:00`), as in Temporal. Day.js rolls these over. This covers `yuga()`, `yuga.utc`, `yuga.tz` and `parseZone`. Clock times that a time zone skipped still move, formats with a template still roll over, and objects and arrays still take the last month or day for one past the end. With `lenientParse`, text in the shapes core reads is checked the same (`2026-02-30Z` is invalid), and shapes only the addon reads still roll over (`20260230`). A space-separated time with an offset out of range is still read by `lenientParse`, as before.
