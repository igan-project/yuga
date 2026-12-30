---
"yugajs": patch
---

`yuga.interval(text)` with a shortened end no longer searches the time zone's name for the time: after `2024-05-15T10:00:00-04:00[America/Toronto]`, the end `12:00` takes the start's offset again (it was read in the default time zone, or invalid, for names with a `T` such as `America/Toronto`, `Asia/Tokyo` or `UTC`, and after a `[u-ca=…]` annotation), and an end with its own time zone, such as `12:00[America/Toronto]` or `17[Europe/Paris]`, is read.

An end without an offset or a time zone of its own now takes the start's, the zone and the calendar included, also a full date and time: in `2024-05-15T10:00[Europe/Paris]/12:00` and `…/2024-05-16T12:00` the end is in Paris (it was read in the default time zone), with the zone's offset at the end. An end with its own time zone, such as `12:00[Asia/Tokyo]`, is read in it, without the start's offset.
