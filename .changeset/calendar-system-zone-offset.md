---
"yugajs": patch
---

Dates in another calendar (`yugajs/extension/calendar-systems`) in the system's time zone keep their UTC offset and ISO week: the ISO date was written over the offset (`+00:30` instead of `-04:00`). RFC 2822 strings, and other strings that aren't ISO 8601, are parsed faster: no copy of the string unless it has a comment, and no `Date` to check the date. `diff` doesn't copy an instance in another locale when neither is in another calendar.
