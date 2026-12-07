---
"yugajs": patch
---

`YY` keeps the sign of a negative year, the same as Moment.js: the year -1 is `-01`, it was `01` (which reads as 2001). A year ending in 00 is still `00`.
