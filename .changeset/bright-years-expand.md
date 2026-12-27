---
"yugajs": patch
---

The `iso` addon reads years with a sign and 6 digits (`+010000`, `-000001`) with a time zone or other annotation, so `toTemporal().toString()` of a year outside 0000 to 9999 reads back. They were invalid.
