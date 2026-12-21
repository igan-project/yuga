---
"yugajs": patch
---

`humanize()` describes a rule in another calendar (`RSCALE`, RFC 7529) in that calendar: the months are named the way the calendar and the locale write them (`RSCALE=HEBREW;BYMONTH=5L` reads "in Adar I", not "in 5L"), and `SKIP=BACKWARD` and `SKIP=FORWARD` are described. The new words are `skipBackward` and `skipForward` of a locale's `recurrence`, English's are used for a locale that doesn't have them.
