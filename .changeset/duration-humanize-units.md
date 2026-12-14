---
"yugajs": patch
---

fix(duration): `humanize` reads a `relativeTime` threshold's unit in any spelling (`"days"`, `"d"`, `"weeks"`, `"w"`), like `from` and `fromNow` do, rather than giving Invalid Date for any but the long singular name.
