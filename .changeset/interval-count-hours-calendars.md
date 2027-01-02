---
"yugajs": patch
---

Fixed: `count("hour")` of an interval in another calendar could miss hours in a time zone whose offset isn't a whole number of hours.
