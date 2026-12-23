---
"yugajs": minor
---

**Breaking:** core is now only the engine (time zones and offsets, fields, parsing ISO 8601 strings and numbers, units, `add` and `subtract`, the getters, `with`, `$`, `valueOf`, `unix`, `toDate`, `toISOString`, `toJSON`, `toString`, `isValid`, `toTemporal`, Node.js inspect), about 6.1 KB of brotli instead of 8.7 KB. Everything else Day.js has is an addon you install with `yuga.with(...)`. The old behavior is removed from core with no aliases. Without an addon its members are absent from that factory's types (a type error), and at runtime they are not there.

| Was in core                                                                              | Addon (`yugajs/addons/<name>`) | Without it                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `startOf`, `endOf`, `isBefore`, `isAfter`, `isSame`, `isSameOrBefore`, `isSameOrAfter`   | `bounds`                       | the methods are absent                                                                                                                                                            |
| `format`, its tokens, `yuga.$.format` and `yuga.$.formatToken`                           | `format` (installs `locales`)  | no `format`                                                                                                                                                                       |
| `yuga.locale`, `yuga.locales`, `yuga.en`, `yuga.Ls`, `instance.locale()`, `{ locale }`   | `locales`                      | none of them, every instance is English (`en`, weeks start on Sunday). Locales built from any tag through `Intl`, merging a partial locale, and `yuga.$.localeOf` are the addon's |
| `set` and the setter forms of the unit methods (`hour(5)`, `month(1)`)                   | `setters`                      | `hour()` and the other unit methods only read. `inputs` (the object form of `set`) installs it                                                                                    |
| `get`                                                                                    | `get`                          | no `get`, use `hour()` and the other getters                                                                                                                                      |
| `toString` with the zone's name, `toUTCString`, `offsetName`                             | `zoneNames`                    | `toString()` has the numeric offset where the name was (`Mon Dec 21 2026 10:00:00 GMT+0200`), the same in every engine. `toUTCString` and `offsetName` are absent                 |
| RFC 2822 strings (`Wed, 15 May 2024 10:20:30 +0200`)                                     | `rfc2822`                      | read by the engine's `Date` parser, which differs between engines                                                                                                                 |
| `2024/05/15`, `20240515`, `2024-5-5`, `May 15, 2024` and the other forms of `Date.parse` | `lenientParse`                 | invalid. Core reads ISO 8601 (`2024-05-15`, `2024-05-15T10:20:30Z`, with an offset or an expanded year) and nothing else                                                          |
| `diff`, with its `exact` option and `yuga.DiffOptions`                                   | `diff`                         | absent                                                                                                                                                                            |
| `yuga.augment`                                                                           | `augment`                      | absent                                                                                                                                                                            |

To migrate, install what you use (a Day.js project takes all of them, the codemod writes this):

```ts
import { yuga as base } from "yugajs";
import {
  bounds,
  diff,
  format,
  get,
  lenientParse,
  rfc2822,
  setters,
  zoneNames,
} from "yugajs/addons";

export const yuga = base.with(diff, bounds, format, get, lenientParse, rfc2822, setters, zoneNames);
```

- Addons list the addons they use as `dependencies`, which are installed first with their default config, so `weeks` installs `format` and `setters`, `interval` installs `duration`, `diff`, `bounds`, `format` and `setters`, and `recurrence` installs `zoneNames`, `bounds`, `format` and `setters`. Check `dependencies` of the addons you use, not the addons they pull in.
- `format` installs `locales`: a locale switched by a tag needs nothing more.
- The Day.js codemod (`yugajs-codemod`) writes a module that installs `diff`, `bounds`, `format`, `get`, `lenientParse`, `rfc2822`, `setters` and `zoneNames` for every Day.js project (even one with no `extend`), then the addons of the `extend` calls.
- `yuga.$` loses `localeOf`, `format`, `formatToken` and `intlName` (public in 0.4.0): the `locales` and `format` addons set `localeOf`, `format` and `formatToken` on their factories, `intlName` is internal to the `locales` addon (and `intlNameOf` stays in `yugajs/addons/shared`). It gains `rfc` (the hook of `rfc2822`) and `localeName` (the hook of `locales`), both for addons, and `valueOfAdd`.
- The type `yuga.Fields.Mutators` is removed. `yuga.Augmenter` and `yuga.AugmentOptions` are the `augment` addon's. `toISOString`, `toJSON` and `toString` stay in core: `JSON.stringify(date)` is the ISO string and `String(date)` the numeric-offset form.
- `augment` changes every method, including those addons install (`format`, `add` of `duration`, …), on every factory made after `augment` was installed (`with(augment)`, anywhere in the program; one made before isn't tracked), the ones made later too, once each. An augmenter gets the real class (`new Class()`, `instanceof` and `extends` work), and a call goes through its wrapper once, whatever addons wrap the method. A method it adds goes on core once, `delete Class.prototype.format` removes an addon's method from every factory (a call then falls back to core's method of that name, or is a `TypeError`). Statics set on a factory's class and changes made after an `await` aren't applied to factories. Apps that never install `augment` pay nothing: core keeps no registry of factories. A function that throws is reported once and never throws out of `augment`, `{ warn: false }` turns off the first call's warning. `yuga.$.previous` gives core's method as it was before `augment`.
- `yuga.$.lazy` and `yuga.$.resolveLocale` are no longer on `$` (internal to `locales`).
- **Breaking:** an addon's config is given as a tuple, `yuga.with([relativeTime, { rounding: Math.floor }], format)`, so several addons with configs go in one call. The old `with(addon, config)` is removed: a bare object in `with` is a type error and ignored at runtime (never throws). Each tuple's config is checked against its addon's config type, and an addon with no config can't be given one. Tuples and bare addons mix in up to 8 entries, any number of bare addons. The type `yuga.ConfigArgs` is replaced by `yuga.WithEntry`.
- **Breaking:** an instance, duration, interval or rule from a factory with fewer addons is no longer assignable to the type of one with more (`const a: Yuga<"format"> = yuga()` is a type error), the other way is. Before, it held only for addons that add members to the types, not for `lenientParse`, `rfc2822`, `parseZone` and the like. A function that takes a rule or an interval of a bigger factory (`conflicts`, `overlaps`) no longer takes one of a smaller factory in types (at runtime it does).
- `yuga.$.previous(name)` is public and documented, for addons that wrap a method (`defineAddon`): it gives the holder `{ f }` of the method this factory's class had before the addon (another addon's, or core's), and `f` is called with the instance as `this`.
