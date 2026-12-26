---
"yugajs": patch
---

Frozen instances and recurrence rules can be read, and equal ones stay deep equal whichever was read. A `Date` of another realm (`vm`, iframes, jsdom) or made before a mock replaced `Date` is read. With `yugajs/addons/inputs`, an object with a key that isn't a unit is now invalid (a serialized Firestore timestamp read as a date in 2080), though Day.js ignores such keys.
