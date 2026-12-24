---
"yugajs": patch
---

The types of the addons now accept exactly the calls that work.

- `preciseDiff`'s `largest` and `smallest` no longer take the quarter, which Temporal doesn't have (`yuga.PreciseUnit`).
- `recurrence`'s `frequency` takes only the frequencies and units a rule reads (`"quarter"`, `"millisecond"` and `"D"` are type errors, they made an invalid rule), and `duration` takes milliseconds, ISO 8601 text (`"PT1H30M"`), an object of weeks to milliseconds or a duration, instead of any string or object.
- With the `inputs` addon, `recurrence`'s `start`, `until`, `dates` and `exclude` take what `inputs` parses (`until: [2024, 5, 1]`).
- **Breaking:** `"islamic"` and `"islamic-rgsa"` are no longer chronology ids: no engine's Temporal reads them, and they were ignored (the ISO calendar).
- `Locale.formats` is keyed by `LT`, `LTS`, `L`, `LL`, `LLL`, `LLLL`, `l`, `ll`, `lll` and `llll` (`yuga.LocalizedFormatKey`).
