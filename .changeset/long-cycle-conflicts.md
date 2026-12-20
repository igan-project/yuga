---
"yugajs": patch
---

`conflicts` decides a counted rule with a long repeat cycle (a daily rule every 80 days, an hourly one every 97 hours, with a `count`) instead of answering undecided, whenever the last occurrence is within 50,000 years.
