---
"yugajs": patch
---

`contains` and `conflicts` no longer put the end of a long counted rule one occurrence early when the rule's time zone changes its clock just after a 50-year boundary of the search (Australia/Lord_Howe, for example).
