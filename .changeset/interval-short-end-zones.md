---
"yugajs": patch
---

`yuga.interval(text)` with a shortened end no longer searches the time zone's name for the time: after `2024-05-15T10:00:00-04:00[America/Toronto]`, the end `12:00` takes the start's offset again (it was read in the default time zone, or invalid, for names with a `T` such as `America/Toronto`, `Asia/Tokyo` or `UTC`, and after a `[u-ca=…]` annotation), and an end with its own time zone, such as `12:00[America/Toronto]` or `17[Europe/Paris]`, is read.
