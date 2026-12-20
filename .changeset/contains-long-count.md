---
"yugajs": patch
---

`contains` on a rule with a long `count` is right in every time zone, at any count (it was `false` past 100,000 occurrences in zones such as Pacific/Chatham or for weekly rules in America/New_York), and answers quickly.
