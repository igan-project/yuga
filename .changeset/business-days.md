---
"yugajs": minor
---

New `yugajs/extension/business-days` adds working days and holidays: `isBusinessDay()`, `isHoliday()`, `businessAdd(n)`, `businessSubtract(n)`, `nextBusinessDay()`, `prevBusinessDay()`, `businessDiff(other)`, `businessDaysIntoMonth()`, `monthBusinessDays()` and `monthBusinessWeeks()`, with the names of Moment.js's `moment-business-days`. Unlike the plugins of Moment.js and Day.js, the weekend isn't always Saturday and Sunday: it comes from the locale (`Intl.Locale#getWeekInfo()`, `he-IL` and `ar-SA` have Friday and Saturday). `yuga.extend(businessDays, { workingDays, holidays })` configures it, and so does a locale's `businessDays`. `holidays` are dates (sorted once, counted with a binary search) or a function of an instance, compared by calendar day in the instance's time zone. `businessAdd(250)` and `businessDiff` across years count whole weeks and the holidays in the range rather than a day at a time.
