---
"yugajs": minor
---

A `recurrence` plugin, `yugajs/plugin/recurrence`: recurring dates from RFC 5545 rules (`RRULE`, `RDATE` and `EXDATE`). `yuga.recurrence(text)` reads iCalendar lines (`DTSTART;TZID=Europe/Paris:20240101T090000` and an `RRULE`), or a bare `RRULE` value with a start, and `yuga.recurrence(options, start)` takes the same parts as options (`freq`, `interval`, `count`, `until`, every `BY*` part, `weekStart`, `dates` and `except`). A rule's occurrences are instances in the time zone and locale of its start, through `next`, `previous`, `between`, `all`, `includes`, `count` and lazy iteration (`for (const date of rule)`), and `toString` writes the lines back. Rules expand in wall-clock time, so a weekly 09:00 rule stays at 09:00 across DST, and dates that don't exist (February 30, a time a DST change skips) are left out. It is a new engine on the core's wall-clock arithmetic, tested against every example of the RFC and against rrule-temporal and rrule.js.
