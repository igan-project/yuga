---
"yugajs": patch
---

Setting a wall-clock field across a change of offset in a time zone is about 7 times as fast: `yuga.tz("2024-03-31 01:50", "Europe/Berlin").hour(2)`, `set("minute", 70)`, `round("hour")` and the other setters, `startOf` and `add` of days near a DST change, and parsing a wall clock close to one. The new wall clock is resolved with the cached offsets on either side of the transition rather than with Temporal, which is now only used for two transitions within a day of each other and at the ends of the range of dates. The results are the same: the instance's offset when it's still valid, a skipped time moved forward by the gap, and the earlier offset of a repeated time otherwise.
