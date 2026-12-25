---
"yugajs": minor
---

**Breaking:** factories are immutable, so `with` is cached. Nothing changes a factory after it is made, and the setters that did return a new factory instead. The old calls are removed with no aliases.

| Was                                                                                 | Now                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yuga.locale("fr")` set the locale of the factory and returned its name             | returns a new factory whose locale is `fr`. `yuga.locale()` still returns the current tag. An unknown locale returns the same factory                                                        |
| `yuga.locale(object)`, `yuga.locale(name, object)` registered a locale (and set it) | `yuga.define({ locales: { name: object } })`, then `yuga.locale(name)`                                                                                                                       |
| `yuga.locale(name, object, true)` resolved without setting                          | gone, `yuga.define({ locales })` registers                                                                                                                                                   |
| `yuga.tz.setDefault(zone)`                                                          | `yuga.tz.default(zone)` returns a new factory with that default time zone (`null` is the system's, an unknown zone returns the same factory). `yuga.tz.default()` returns the zone or `null` |
| `yuga.chronology(id)` set the chronology and returned it                            | returns a new factory with that chronology. `yuga.chronology()` returns the id. A locale tag with a calendar (`yuga.locale("he-u-ca-hebrew")`) makes a factory with both                     |
| `yuga.locales`, `yuga.Ls` were writable                                             | read-only views: a name can't be added or replaced                                                                                                                                           |

- `yuga.define({ locales, calendars })` is the one way to register global data, for every factory. Each addon adds its key to the exported `yuga.Definitions` interface (declaration merging) and handles it when installed: `locales` (`yugajs/addons/locales`) and `calendars` (`yugajs/addons/custom-chronology`). A key whose addon the factory lacks is ignored. It returns `null`. A locale that isn't a full one is merged over the locale of its name, the registered one or the one built from `Intl`: `yuga.define({ locales: { fr: { weekStart: 1 } } })` changes one setting and keeps the rest. `yuga.define` takes the locale types of the factory it's called on.

- `yuga.locales` and `yuga.Ls` don't take a new or replaced name, nothing else registers a locale. `define` on a factory without the addon that reads its key does nothing, and warns in development.
- Don't change the hooks (`yuga.$`) of a factory after it is made: `with(addon)` is cached, so it's shared. Install an addon that sets them instead.
