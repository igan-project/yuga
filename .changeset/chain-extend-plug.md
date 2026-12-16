---
"yugajs": minor
---

`yuga.extend` and `yuga.plug` return the factory, so installs chain in one line: `yuga.extend(relativeTime).extend(weeks).plug(duration)`, the same as Day.js's `extend`. An install that does nothing (already installed, or not a function) still returns it.
