---
"yugajs": patch
---

`isBetween` reads string bounds in the default time zone (`yuga.tz.setDefault`), the same as `isBefore` and `isAfter`: it read them in the system's, so an instance could be after one bound and before the other without being between them. Core exposes how it reads the argument of a comparison as `yuga.$.epoch(parsable)`, the epoch milliseconds of a parsable without creating an instance, which `isBetween` and `calendar` now use.
