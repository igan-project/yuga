---
"yugajs": patch
---

Parsing a recurrence rule is about 30% faster and `next` is about 25% faster, with no change in behavior. The rule text is read in one pass without regular expressions, and the candidates of a period share one offset window.
