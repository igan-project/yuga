---
"yugajs": patch
---

Lithuanian and Bulgarian `MMM` is the month's name rather than `03`, and `L` and `LL` of a tag with Chinese decimal digits have the month's number rather than its name. `customParseFormat` reads back month and weekday names with spaces, digits or a hyphen, such as Japanese `10月`.
