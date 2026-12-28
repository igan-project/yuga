---
"yugajs": minor
---

**Breaking:** With a list of formats and no strict parsing, a format that reads the whole text now wins over one that reads only its start: `yuga("3/4/2026 2:05 PM", ["M/D/YYYY", "M/D/YYYY h:mm A"])` keeps the time, whatever the order of the list. `Do` still takes any text right after its digits, so for a list with it the order can matter, as before (`15-May` with `Do` and `D-MMM`).
