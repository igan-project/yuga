---
"yugajs": patch
---

`yugajs/extension/calendar-systems` keeps locale names with other parts valid: dropping the calendar of `"de-u-ca-hebrew-x-foo"` gives `"de-x-foo"` (it was `"de-u-x-foo"`, which `Intl` rejects, so the names were English), a calendar is added before the private use part (`"de-x-foo"` in Persian is `"de-u-ca-persian-x-foo"`), and a `-u-ca` in the private use part isn't a calendar (`"de-x-u-ca-hebrew"` is ISO, the same as `Intl`).
