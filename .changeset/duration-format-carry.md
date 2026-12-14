---
"yugajs": patch
---

fix(duration-format): a rounding to significant digits that carries into the next unit counts that unit one too high no more. `yuga.duration(9999).format("ss SSS", { precision: 2, useSignificantDigits: true })` is `"10"` (it was `"11"`), and `"h:mm:ss.SSS"` with `trim: false` is `"0:00:10.000"`. The carried unit takes the rounded whole value, not its fraction too.
