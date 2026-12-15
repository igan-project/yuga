---
"yugajs": patch
---

The chronology extension reads two new hooks of `yuga.$.calendar`, `known` (whether a calendar id is valid although `Intl` doesn't know it) and `names` (the name of an instance's month or era), which `yugajs/extension/custom-chronology` sets. It costs the extension 8 bytes of brotli.
