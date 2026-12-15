---
"yugajs": patch
---

Types only: a literal out of range is a type error where a number has a range, while any `number` (a variable, a computed value) still type-checks. `yuga.recurrence(options)` and `recurrence.with(options)` check `byMonth` (1 to 12), `byHour` (0 to 23), `byMinute` and `bySecond` (0 to 59), and the `weekday` of a `byDay` object (a `yuga.Weekday`, 0 is Sunday), with `yuga.RecurrenceMonth`, `yuga.RecurrenceHour`, `yuga.RecurrenceSixty` and `yuga.RecurrenceRanged`. `yuga.RecurrenceOptions` and `yuga.RecurrenceDay` take type parameters for those, `number` by default. `BusinessDaysConfig<yuga.Weekday>` (`yugajs/extension/business-days`) types `workingDays` as weekdays; `yuga.extend(businessDays, config)` and `locale.businessDays` still take any number, and a value out of range is still ignored at runtime.
