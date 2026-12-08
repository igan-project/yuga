---
"yugajs": minor
---

`yuga.$.cascade` is removed. It was never a hook an extension could use: it had to write an instance's internal field cache, which the public types don't expose, nothing overrode it, and its documentation was wrong. Instances compute their unit fields themselves on the first read, as before.
