---
"yugajs": patch
---

`parseFormat` now takes time in proportion to the text's length, so long text no longer takes seconds. It also keeps a word whole when a letter outside the Basic Multilingual Plane follows a month, weekday or meridiem name in it (`May𠮷`). `relativeTime` (and a duration's `humanize`) with a `thresholds` list whose first steps have no `d` now skips them, instead of answering "a few seconds" for any distance.
