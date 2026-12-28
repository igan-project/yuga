---
"yugajs": patch
---

A locale object that inherits from a built-in or loaded one (`Object.create`, a class instance) uses its own `months` and `monthsShort` next to a day too (`D MMMM`), as a copy made with `{ ...locale, months }` does. Nothing is written to the object, and a frozen one no longer throws when it is formatted.
