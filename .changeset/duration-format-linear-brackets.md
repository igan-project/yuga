---
"yugajs": patch
---

`duration.format(template)` reads a template in linear time: an unclosed `[` used to scan to the end of the template from each `[` (`"[a".repeat(50000)` took a second, and a template ten times as long almost two minutes), and so did trimming a long run of separators. A literal in brackets is up to 256 characters, the same bound as `format`'s; a longer one is read as tokens, as `format` does. Literals keep moment-duration-format's reading otherwise (`"[]]"` is `"]"`). In `yugajs/extension/relative-time`, `numeric: "never"` drops the `%d` of a locale's strings in linear time, and so does reading the calendar out of a locale name; a part of one character ends the name's `-u` extension, the same as in `yugajs/extension/calendar-systems`.
