---
"yugajs": minor
---

**Breaking:** a `String` object (`new String("2024-05-15")`) is no longer read as its string. The types never allowed one: pass the string (`String(value)`).
