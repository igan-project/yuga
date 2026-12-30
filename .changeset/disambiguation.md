---
"yugajs": minor
---

A new addon, `yugajs/addons/disambiguation`, chooses what happens to a clock time that a time zone skips or repeats, with `Temporal`'s choices: `yuga(text, { zone: "America/New_York", disambiguation: "later" })`. `"reject"` gives an invalid date whose `reason` is `"skipped-time"` or `"repeated-time"`.
