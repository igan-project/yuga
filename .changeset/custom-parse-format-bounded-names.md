---
"yugajs": patch
---

`yugajs/extension/custom-parse-format` reads a string that doesn't match its format in linear time: a name (`dddd`, `ddd`, `dd`, `A`, `a`) reads at most 5 words, and a word of a name (`MMMM` and `MMM` too) at most 64 UTF-16 code units. The longest names of `Intl` and Day.js are 3 words and 24 units, but a registered locale with longer names no longer parses them. Unbounded, `"dddd A H"` took 160 ms for 8000 words that didn't match (quadratic) and `"dddd A dd H"` 425 ms for 800 (cubic), they now take under a millisecond at any length. Text after a format that ends with a name is ignored, the same as after other tokens and as Day.js: `"2024-05-15 10:00 AM UTC"` in `"YYYY-MM-DD hh:mm A"` and `"2024-05-13 Monday morning"` in `"YYYY-MM-DD dddd"` were invalid.
