---
"yugajs": minor
---

Add `rule.humanize()` to recurrence rules. It describes a rule in words, such as "every 2 weeks on Monday and Wednesday at 9:30 AM EST for 10 times". Weekday and month names, ordinals, units, times and dates come from the rule's locale. Pass `{ start: true }` to add the start date and `{ zone: false }` to leave out the time zone. An invalid rule gives "Invalid Recurrence".

- English has its full sentence built in. Another language reads naturally with its locale pack (`yugajs/locale/recurrence/<tag>`, or `yugajs/locale/<tag>`). Without one the rule is described with what `Intl` gives alone, joined by `·` (Japanese: `"2 週間 · 月曜日、水曜日 · 9:30 · 10×"`), with no English word.
- A locale of your own translates the phrases in its optional `recurrence` entry (`yuga.RecurrenceWords`): whole phrases with placeholders (`"every {unit}"`), with tables for the plural category, gender and ordinals.
