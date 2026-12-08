---
"yugajs": minor
---

Extensions and plugins are given both targets: an extension is called with `(config, yugaClass, factory)` and a plugin with `(config, factory, yugaClass)`, and `yuga.YugaClass` is typed with its `prototype` and the static `create(epoch, zone, localeName?, temporal?)`. An extension can create instances and reach core's hooks from its arguments, without importing `Yuga` or `yuga` from `yugajs` (`is-today` does).
