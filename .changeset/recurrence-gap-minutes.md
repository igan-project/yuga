---
"yugajs": patch
---

`contains` and `conflicts` no longer put the end of a counted rule that is hourly or faster one occurrence late or early at a clock change. The wall clocks of one hour, minute or second (02:15 and 02:30 in Australia/Lord_Howe, whose clock moves 30 minutes) are put in order together, as `all()` does, and a start at a clock change (in or after its hour) finds the wall clocks of its period that the gap moves to it.
