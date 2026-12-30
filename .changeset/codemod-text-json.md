---
"@yugajs/codemod": minor
---

The codemod keeps Day.js's UTC text and JSON of a date, since yugajs writes the local time with the zone: `toJSON()` becomes `toISOString()`, `toString()`, `toLocaleString()`, `String(date)` and template literals use `toUTCString()`, and a date written in `JSON.stringify` is converted too. It rewrites a value that is a date in every case the file shows (a variable, a ternary or `||`, an element of a `Dayjs[]`, a function of the file, a value destructured out of a typed one, React's state and refs). What it can't keep, such as a value that is a date in some cases only, gets a TODO, and the summary names the files where it couldn't tell whether a date becomes text or JSON, such as one handed to an unknown function.
