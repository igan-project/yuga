---
"yugajs": minor
---

**Breaking:** `months` and `monthsShort` of your own, given without `$months` and `$monthsShort`, are now used in every template, also next to a day (`D MMM`). Before, a language `Intl` knows kept its own names there. Each of the two lists is decided on its own. To keep other names next to a day, give them as `$months` or `$monthsShort`. They are also what parsing reads there: the names `Intl` writes in a date (Russian's "мая") are no longer read.
