---
"yugajs": patch
---

A value typed as a union of factories with different addons (`withRelativeTime | withChronology`) can be called. Before, `yugajs/addons/relative-time`, `yugajs/addons/disambiguation` or another addon that adds a key to a locale could make it "not callable".
