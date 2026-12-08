---
"yugajs": patch
---

`yuga.plug` takes an optional config the same as `yuga.extend` (a `Plugin<Config | undefined>` can be plugged with or without one), both share the new `yuga.ConfigArgs` type. The built-in extensions without a config are typed `Extension<undefined>` (they were `Extension<void>`, and `localizedFormat` a plain function), so `yuga.extend(iso, undefined)` is now a type error.
