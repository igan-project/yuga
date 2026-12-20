---
"yugajs": minor
---

Add `rule.humanize()` to recurrence rules. It describes a rule in words, such as "every 2 weeks on Monday and Wednesday at 9:30 AM EST for 10 times". Weekday and month names, ordinals, units, times and dates come from the rule's locale, and a locale can translate the connecting words ("every", "on", "at", "until"…) in a new optional `recurrence` entry. Pass `{ start: true }` to add the start date and `{ zone: false }` to leave out the time zone. An invalid rule gives "Invalid Recurrence".
