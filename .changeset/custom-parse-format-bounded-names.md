---
"yugajs": patch
---

`yugajs/extension/custom-parse-format` reads a string that doesn't match its format in linear time: a name token (`dddd`, `ddd`, `dd`, `A`, `a`) reads at most 5 words and a word at most 64 characters (`MMMM` and `MMM` too), the longest names are 3 words and 24 characters. Unbounded, `"dddd A H"` took 160 ms for 8000 words that didn't match (quadratic) and `"dddd A dd H"` 425 ms for 800 (cubic), they now take under a millisecond at any length. Every string that parsed reads the same.
