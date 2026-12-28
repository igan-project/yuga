---
"yugajs": patch
---

Duration text no longer writes numbers with an exponent: `yuga.duration("PT0.000000001S").toString()` is `PT0.000000001S`.
