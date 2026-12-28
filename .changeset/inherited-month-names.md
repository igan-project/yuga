---
"yugajs": patch
---

A locale object that inherits from another one (`Object.create`, a class instance) uses its own `months` and `monthsShort` next to a day too (`D MMMM`), as a copy made with `{ ...locale, months }` does. A frozen object keeps the inherited names there.
