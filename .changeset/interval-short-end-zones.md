---
"yugajs": minor
---

**Breaking:** in `yuga.interval(text)` (the `interval` addon), an end without its own offset or time zone is now wall-clock time in the start's time zone (the bracketed one, else the written offset): `2024-05-15T10:00Z/2024-05-16T12:00` ends at 12:00 UTC and `2024-05-15T10:00[Europe/Paris]/2024-05-17` at midnight in Paris, an end like these was read in the default time zone. A short end with only a time zone of its own no longer takes the start's offset: `2024-05-15T10:00Z/12:00[Europe/Paris]` ends at 12:00 in Paris, it was 12:00 UTC.

To keep the old reading, write the end's own offset, for a date with its time: `2024-05-15T10:00Z/2024-05-17T00:00-04:00`. Text that only `Date` reads, such as `2024-05-16 3:00 PM` with `lenient-parse`, is still read in the system's time zone.

Also fixed: the start's time zone name is no longer searched for the time, so a short end such as `12:00` works after `[America/Toronto]`, `[Asia/Tokyo]`, `[UTC]` or a `[u-ca=…]` annotation, and an end with its own time zone, such as `17[Europe/Paris]`, is read.
