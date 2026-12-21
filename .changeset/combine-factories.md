---
"yugajs": minor
---

Factories built separately combine: `a.with(b)`, or `a(b)`, gives a factory with a's addons and then b's, each with the config it has in its factory, the same as `yuga.with(addonA).with(addonB)`.

- The types follow: `a.with(b)` and `a(b)` are `Factory<IdsA | IdsB>`.
- An addon in both with different configs gets b's (the later one wins, as with `[addon, config]`). An addon b has with no config (a dependency or a bare mention) keeps the config a has for it.
- A factory mixes with addons and tuples in one call: `a.with(b, [tz, { zone: "UTC" }])`.
- Nothing new returns `a` itself. An addon or another function passed to a factory is still parsed (an invalid instance).
- A revoked proxy, or one whose prototype can't be read, is an invalid instance when parsed, never a throw.
