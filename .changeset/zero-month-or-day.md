---
"yugajs": patch
---

A zero month or day read by a format (`"2024-00-10"`) is now the first, as in Day.js, instead of rolling back to the previous month or year; strict parsing still rejects it.
