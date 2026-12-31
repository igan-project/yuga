---
"yugajs": patch
---

`conflicts` no longer counts an occurrence that a rule without a time zone does not have, when the other rule's zone skips its start or its `until`.
