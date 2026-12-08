---
"yugajs": patch
---

A format token's name can be any text: `yuga.$.formatToken("+", …)` threw an invalid regex `SyntaxError`, and so did every `formatToken` call after it. Names are matched as written (in `yuga.$.parseTokens` and `yuga.$.tokensMap` too), and an empty name throws a `RangeError`.
