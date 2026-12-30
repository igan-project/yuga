---
"@yugajs/codemod": minor
---

The codemod keeps Day.js's UTC text and JSON of a date, since yugajs writes the local time with the zone: `toJSON()` becomes `toISOString()`, `toString()`, `toLocaleString()`, `String(date)` and template literals use `toUTCString()`, and a date written in `JSON.stringify` is converted too. What it can't keep gets a TODO, and the summary says when a file with dates calls `JSON.stringify`.
