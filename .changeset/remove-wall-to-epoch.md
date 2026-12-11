---
"yugajs": minor
---

**Breaking:** `yugajs/extension/array-support` no longer exports `wallToEpoch`, use `yuga.$.fromWall(wall, timeZone)`, which reads a wall clock the same way as core (`wallToEpoch` was `NaN` for the first hours of the range of dates, `[-271821, 3, 19, 23]` in `America/New_York`). The extension exports `arraySupport` only.
