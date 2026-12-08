---
"yugajs": patch
---

Parse tokens are read longest first, whatever order they were added to `yuga.$.parseTokens` in: with `EE` added after `E`, `"YYYY EE"` read `"2024 15"` as January 1st. A custom `YYY` no longer shadows `YYYY`.
