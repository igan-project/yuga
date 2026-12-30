---
"yugajs": minor
---

**Breaking:** in `yuga.interval(text)` (the `interval` addon), an end without its own offset or time zone takes the start's, the calendar included, when it is written in ISO 8601: a short end (`12:00`, `17T12:00`, `06-01T08:00`), a full date and time, or a full date, which ends at its midnight.

- An offset: `2024-05-15T10:00Z/2024-05-16T12:00` ends at 12:00 UTC (it was 12:00 in the default time zone).
- A time zone: `2024-05-15T10:00[Europe/Paris]/12:00` ends at 12:00 in Paris, with Paris's offset at that moment.
- A full date: `2024-05-15T10:00Z/2024-05-17` ends at `2024-05-17T00:00Z`, and `2024-05-15T10:00[Europe/Paris]/2024-05-17` at midnight in Paris (both were midnight in the default time zone).

To keep the old reading, write the end's own offset: `2024-05-15T10:00Z/2024-05-16T12:00-04:00`. An end in any other form (such as `2024-05-16 3:00 PM` with `lenient-parse`) is read as before.

Also fixed: the start's time zone name is no longer searched for the time, so a short end after `[America/Toronto]`, `[Asia/Tokyo]`, `[UTC]` or a `[u-ca=…]` annotation takes the start's offset, and an end with its own time zone, such as `17[Europe/Paris]`, is read.
