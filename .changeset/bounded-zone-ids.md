---
"yugajs": patch
---

fix: the cache of time zone ids keeps at most 1000 of them. It was keyed by the time zone as written and `Temporal` reads any casing, so time zones from user input (`"aSiA/tOkYo"`) grew it without end: 200,000 spellings of one time zone kept about 8 MB. When it's full every id is dropped, the same as the caches of templates and formatters.
