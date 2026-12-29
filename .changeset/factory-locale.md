---
"yugajs": minor
---

**Breaking:** a date given to a factory made with `yuga.locale(tag)` takes that factory's locale: `he(date)` is in Hebrew, also when the date's locale was set with `.locale()`. To keep another locale, pass it in the call, `he(date, { locale: date.localeName })`. A factory whose locale was never chosen keeps the date's, as do the methods of a date. A recurrence rule follows the same rule for dates from another factory. `min`, `max`, intervals and rules keep a locale set by hand on a date of their own factory. This is also so for a factory made with a locale pack. `yuga.locale("en")` on a factory whose locale was never chosen is now a new factory, not the same one: it has the same locale data, `updateLocale` on either is seen by both, but a factory made from it with `with` is not the one `yuga.with` makes.
