---
"yugajs": minor
---

`yugajs/plugin/parse-zone` adds `yuga.parseZone(string, format?, locale?, strict?)`, Moment.js's `moment.parseZone`: the instance keeps the offset written in the string, in a fixed offset time zone (`yuga.parseZone("2024-01-01T10:00:00+05:00").format()` is `"2024-01-01T10:00:00+05:00"`), and is in UTC for `Z` and strings without an offset. It reads the `Z` and `ZZ` tokens of `custom-parse-format`, and with `iso` hour-only offsets (`+05`) and RFC 9557 annotations, whose named time zone it keeps. Core keeps the offset of the last string it parsed in `yuga.$.offset` (minutes east of UTC), so the plugin reads the string once.
