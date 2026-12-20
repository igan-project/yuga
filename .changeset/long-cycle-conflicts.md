---
"yugajs": patch
---

`conflicts` decides a counted rule with a long repeat cycle (a daily rule every 80 days, an hourly one every 97 hours, with a `count`) instead of answering undecided, whenever its last occurrence is within 20,000 years of 2100 (or of its start, if that is later).
