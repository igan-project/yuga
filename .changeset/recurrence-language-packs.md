---
"yugajs": minor
---

`humanize()` of a recurrence rule reads naturally in 100 languages, through opt-in packs of the words: `import fr from "yugajs/recurrence/fr"; yuga.locale("fr", fr)`.

- `Intl` has no connecting words of a rule ("every", "on the", "until", "times"), and word by word doesn't work across languages. A pack holds whole phrases with placeholders (`"every {unit}"`), with tables for the plural category, the unit's gender, a weekday's gender and the ordinals, the word order of the sentence (`order`), and the forms of weekdays and months that follow a preposition (`onDays`, `inMonths`). Lists are written by `Intl.ListFormat`.
- Each language is its own file, an app pays for the ones it imports (CLDR's modern coverage: every language but English, which is built in). A language without a pack keeps English phrases with the names from `Intl`.
- Breaking (before v1): `RecurrenceWords` is the phrases above, not single words: `every` is a phrase (or a table) rather than a word or a function, and `on`, `at`, `until`, `for`, `times`, `startingFrom` and the others are phrases with `{placeholders}` (`count` replaces `for`, `time` and `times`, `from` replaces `startingFrom`). English's output is unchanged.
- `yuga.locale(name, partial)` types accept a partial locale, as it always merged one.
