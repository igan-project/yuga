---
"yugajs": minor
---

New `yugajs/extension/is-dst` extension: `isDST()` checks if an instance is in daylight saving time in its time zone, Moment.js's `isDST()`, which Day.js never had. An instance is in DST when its offset is ahead of the smaller of its zone's offsets in January and June of its year, so `yuga.tz("2024-07-01", "America/New_York").isDST()` is `true`, `Australia/Sydney` is in DST in January, and UTC, fixed offsets (`"+05:00"`) and invalid instances never are. Zones with negative DST in the tz database (`Europe/Dublin`) are in DST in summer, the same as Moment.js. The offsets of January and June are taken on the 15th and kept per time zone and year (at most 1000), so a later call is a lookup; Moment.js takes them on the instance's own day, which differs only in a year whose offset changed within January or June.
