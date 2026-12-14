---
"yugajs": patch
---

fix(custom-parse-format): the `a` token reads the lowercase meridiem the locale's own `meridiem` writes (`meridiem(hour, 0, true)`), and `A` the uppercase one (`meridiem(hour, 0, false)`), as Day.js does. A locale whose two cases are different words (`"5 eve"` with `h a`, which `format` writes) now parses, with the hour 17, rather than being invalid. The built-in locales are the same.
