---
"yugajs": patch
---

Rule descriptions (`humanize()`) use the right plural, preposition and unit words.

- An interval of 21, 31 or 101 keeps its number in Belarusian, Bosnian, Croatian, Icelandic, Latvian, Lithuanian, Lower and Upper Sorbian, Russian, Serbian, Slovenian and Ukrainian (it read as "every week", the phrase of 1).
- The word before a time depends on the hour in Spanish, Catalan, Portuguese and Italian ("a la 1:00", "a las 2:00"). `RecurrenceWords.at` can be a table keyed by the first hour as it is written.
- Without a pack, locales that `Intl` has no unit words for (`az-Cyrl`, `pa-Arab`) write the words of their language, not the symbols "w" and "min".
