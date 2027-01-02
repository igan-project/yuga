---
"yugajs": patch
---

Duration text no longer writes numbers with an exponent: `yuga.duration({ seconds: 1e22 }).toString()` is `PT10000000000000000000000S`, not `PT1e+22S`.
