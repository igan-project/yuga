---
"yugajs": patch
---

`format` is about 1.4 times faster on an invalid instance and 3–8% faster on a valid one, with no change in behavior. Looking up an instance's locale no longer goes through a dictionary.
