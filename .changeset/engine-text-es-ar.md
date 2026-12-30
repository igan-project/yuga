---
"yugajs": patch
---

The text the engine writes is CLDR's in two more places where WebKit on Linux differed: Spanish's `p. m.` has a plain space, and `ar` (without a region) has Latin digits, in ranges, durations, relative times and, with the `locales` addon, `toLocaleString`. Ask for Arabic digits with `ar-u-nu-arab` or the `numberingSystem` option.
