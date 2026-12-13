---
"yugajs": patch
---

fix(calendar-systems): adding months to a Chinese or Dangi date no longer takes time that grows with the months. `add(1_000_000, "month")` took 4 ms in V8 and 7 ms in Firefox, and `diff(…, "month")`, `diff(…, "year", true)`, `from`, `fromNow` and `toNow` across the range of dates about 60 ms in V8 and 100 ms in Firefox, in Temporal's `add`. A Chinese month starts on a new moon: the month so many months on is found from the mean synodic month and read off one Temporal date, with the same results as Temporal's `add` (leap months count, the date is clamped to the end of the month). The months of the Umm al-Qura years in its table and of the Persian years after 1501 are built from their fields rather than added one by one. WebKit, whose Chinese months are ISO's past about 10,000 years, keeps Temporal's `add`.
