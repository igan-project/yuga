---
"yugajs": patch
---

fix(parse-format): a number after an explicit time (`10:20 30`, `9.20 00`) is the next clock field not yet placed (`ss`), or stays text when the hour, minute and second are all placed, rather than another hour, so the format parses the text back to the same date and time. A `preferredOrder` other than `"MDY"`, `"DMY"` or `"YMD"` is ignored, as if there was none, rather than its letters being used as tokens.
