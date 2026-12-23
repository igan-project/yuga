---
"yugajs": minor
"yugajs-codemod": minor
---

**Breaking:** factories are immutable, so `with` is cached. Nothing changes a factory after it is made, and the setters that did return a new factory instead. The old calls are removed with no aliases.

| Was                                                                                 | Now                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yuga.locale("fr")` set the locale of the factory and returned its name             | returns a new factory whose locale is `fr`. `yuga.locale()` still returns the current tag. An unknown locale returns the same factory                                                        |
| `yuga.locale(object)`, `yuga.locale(name, object)` registered a locale (and set it) | `yuga.define({ locales: { name: object } })`, then `yuga.locale(name)`                                                                                                                       |
| `yuga.locale(name, object, true)` resolved without setting                          | gone, `yuga.define({ locales })` registers                                                                                                                                                   |
| `yuga.tz.setDefault(zone)`                                                          | `yuga.tz.default(zone)` returns a new factory with that default time zone (`null` is the system's, an unknown zone returns the same factory). `yuga.tz.default()` returns the zone or `null` |
| `yuga.chronology(id)` set the chronology and returned it                            | returns a new factory with that chronology. `yuga.chronology()` returns the id. A locale tag with a calendar (`yuga.locale("he-u-ca-hebrew")`) makes a factory with both                     |
| `with([customChronology, { calendars }])`                                           | `with(customChronology)` and `yuga.define({ calendars })`                                                                                                                                    |
| `yuga.locales`, `yuga.Ls` were writable                                             | read-only views                                                                                                                                                                              |

- `yuga.define({ locales, calendars })` is the one way to register global data, for every factory. Each addon adds its key to the exported `yuga.Definitions` interface (declaration merging) and handles it when installed: `locales` (`yugajs/addons/locales`) and `calendars` (`yugajs/addons/custom-chronology`). A key whose addon the factory lacks is ignored. It returns `null`. `yuga.locale.load` and `yuga.augment` stay global.
- `with(addon)` is cached by factory and addon: `base.with(addon) === base.with(addon)`, and `with(a, b)` is `with(a).with(b)` through the cache. A tuple with a config, or a factory, makes a new factory each time. Installing an addon the first time costs a lookup after the first call.
- The codemod rewrites a `dayjs.locale("fr");` or `dayjs.tz.setDefault(zone);` statement to `const yugaLocale = yuga.locale("fr");` / `const yugaTz = yuga.tz.default(zone);` with a TODO to use the factory it returns, and `dayjs.locale(name, object)` to `yuga.define({ locales })`.

- `yuga.augment` takes an object of augmenters by key, `augment({ "fix-2551": (Class, factory) => {} }, { quiet: ["fix-2551"] })`, and runs them in key order. The positional form and the `warn` option are removed: `quiet` (`true`, or the keys to silence) replaces `warn`. The development warnings name their key, once per key that isn't quiet. A key applied again with the same function is skipped silently (augment is idempotent, hot reload is safe), with a different function it is skipped and a development warning says so, whatever `quiet` is.
- `yuga.define({ locales })` takes the types of the factory it's called on (the fields of the addons it has). `yuga.locales` and `yuga.Ls` are read-only views, nothing else registers a locale.
- Don't change the hooks (`yuga.$`) of a factory after it is made: `with(addon)` is cached, so it's shared. Install an addon that sets them instead.
