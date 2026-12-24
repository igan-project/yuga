---
"yugajs": minor
---

**Breaking:** core is now only the engine (time zones and offsets, fields, parsing ISO 8601 strings and numbers, units, `add` and `subtract`, the getters, `with`, `$`, `valueOf`, `unix`, `toDate`, `toISOString`, `toJSON`, `toString`, `isValid`, `toTemporal`, Node.js inspect). Everything else Day.js has is an addon you install with `yuga.with(...)`. The old behavior is removed from core with no aliases. Without an addon its members are absent from that factory's types (a type error), and at runtime they are not there.

| Was in core                                                                              | Addon (`yugajs/addons/<name>`) | Without it                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `startOf`, `endOf`, `isBefore`, `isAfter`, `isSame`, `isSameOrBefore`, `isSameOrAfter`   | `bounds`                       | the methods are absent                                                                                                                                                                  |
| `format`, its tokens, `yuga.$.format` and `yuga.$.formatToken`                           | `format` (installs `locales`)  | no `format`                                                                                                                                                                             |
| `yuga.locale`, `yuga.locales`, `yuga.en`, `yuga.Ls`, `instance.locale()`, `{ locale }`   | `locales`                      | none of them, every instance is English (`en`, weeks start on Sunday). Locales built from any tag through `Intl`, merging a partial locale, and `yuga.$.localeOf` are the addon's       |
| `set` and the setter forms of the unit methods (`hour(5)`, `month(1)`)                   | `setters`                      | `hour()` and the other unit methods only read (in JavaScript without types `date.month(3)` ignores the argument and returns the month). `inputs` (the object form of `set`) installs it |
| `get`                                                                                    | `get`                          | no `get`, use `hour()` and the other getters                                                                                                                                            |
| `toString` with the zone's name, `toUTCString`, `offsetName`                             | `zoneNames`                    | `toString()` has the numeric offset where the name was (`Mon Dec 21 2026 10:00:00 GMT+0200`), the same in every engine. `toUTCString` and `offsetName` are absent                       |
| RFC 2822 strings (`Wed, 15 May 2024 10:20:30 +0200`)                                     | `rfc2822`                      | read by the engine's `Date` parser, which differs between engines                                                                                                                       |
| `2024/05/15`, `20240515`, `2024-5-5`, `May 15, 2024` and the other forms of `Date.parse` | `lenientParse`                 | invalid. Core reads ISO 8601 (`2024-05-15`, `2024-05-15T10:20:30Z`, with an offset or an expanded year) and nothing else                                                                |
| `diff`, with its `exact` option and `yuga.DiffOptions`                                   | `diff`                         | absent                                                                                                                                                                                  |
| `yuga.augment`                                                                           | `augment`                      | absent                                                                                                                                                                                  |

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

- Addons list the addons they use as `dependencies`, which are installed first with their default config, so `weeks` installs `format` and `setters`, `interval` installs `duration`, `diff`, `bounds` and `format`, and `recurrence` installs `zoneNames`, `bounds`, `format` and `setters`. `duration`, `durationFormat`, `interval` and `preciseDiff` don't install `setters`. Check `dependencies` of the addons you use, not the addons they pull in.
- `format` installs `locales`: a locale switched by a tag needs nothing more.
- `yuga.$` loses `localeOf`, `format`, `formatToken` and `intlName` (public in 0.4.0): the `locales` and `format` addons set `localeOf`, `format` and `formatToken` on their factories, `intlName` is internal to the `locales` addon (and `intlNameOf` is no longer exported). It gains `rfc` (the hook of `rfc2822`) and `localeName` (the hook of `locales`), both for addons, `valueOfAdd` and `previous(name)` (for addons that wrap a method: it gives the holder `{ f }` of the method this factory's class had before the addon).
- The type `yuga.Fields.Mutators` is removed. `toISOString`, `toJSON` and `toString` stay in core: `JSON.stringify(date)` is the ISO string and `String(date)` the numeric-offset form.
