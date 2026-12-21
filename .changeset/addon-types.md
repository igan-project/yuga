---
"yugajs": patch
---

The types of the addons now accept exactly the calls that work.

- `diff(other, unit, { exact })` type-checks only with the `precise-diff` addon, which is the one that reads `exact`.
- `preciseDiff`'s `largest` and `smallest` no longer take the quarter, which Temporal doesn't have (`yuga.PreciseUnit`).
- `recurrence`'s `frequency` takes only the frequencies and units a rule reads (`"quarter"`, `"millisecond"` and `"D"` are type errors, they made an invalid rule), and `duration` takes milliseconds, ISO 8601 text (`"PT1H30M"`), an object of weeks to milliseconds or a duration, instead of any string or object.
- With the `inputs` addon, `recurrence`'s `start`, `until`, `dates` and `except` take what `inputs` parses (`until: [2024, 5, 1]`). `yuga.RecurrenceOptions` has a fifth type parameter, the factory's addons.
- `yuga.AnyRecurrence` is the members a rule has in every factory, not `RecurrenceMembers<any>`.
- **Breaking:** the `observable` addon no longer declares `Symbol.observable` on the global `SymbolConstructor` of your project, and the instance's `[Symbol.observable]()` member is no longer typed (it was only there when a polyfill defined the symbol). Use the `"@@observable"` key, or declare the symbol yourself, as RxJS's typings do.
- **Breaking:** `"islamic"` and `"islamic-rgsa"` are no longer chronology ids: no engine's Temporal reads them, and they were ignored (the ISO calendar).
- **Breaking:** `customChronology({ calendars })` takes lowercase ids, and not `"gregory"` or `"iso8601"`, as it reads them. Add your ids to `yuga.Chronologies` (declaration merging) to type them for `chronology(id)`.
- `Locale.formats` is keyed by `LT`, `LTS`, `L`, `LL`, `LLL`, `LLLL`, `l`, `ll`, `lll` and `llll` (`yuga.LocalizedFormatKey`), and `resolveLocale`'s partial locale is a `Partial<yuga.Locale>`.
