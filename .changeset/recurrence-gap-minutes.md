---
"yugajs": patch
---

`contains` and `conflicts` no longer put the end of a counted hourly rule with several minutes one occurrence late when a clock change moves one of them past the other (02:15 and 02:30 in Australia/Lord_Howe, whose clock moves 30 minutes).
