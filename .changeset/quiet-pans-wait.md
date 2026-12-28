---
"yugajs": minor
---

**Breaking:** an ISO 8601 date or time that doesn't exist is now invalid, with and without an offset, where it was read as another date: month `00` or `13`, day `00` or past the end of its month (`2026-02-30`), hour `24` and up, minute `60` and up, second `61` and up (a leap second, `:60`, is still read as `:59`). Day.js rolls these over. This covers `yuga()`, `yuga.utc`, `yuga.tz` and `parseZone`. Clock times that a time zone skipped still move, and object, array and number input, formats with a template and `lenientParse`'s loose forms (`2026/02/30`) still roll over.
