---
"yugajs": minor
---

**Breaking:** three parts of core that not every app uses are now addons, so core is smaller (about 1.2 KB of brotli less). The old behavior is removed from core with no aliases.

| Part                                                                    | Addon                                    | Without it                                                                                                                                                                   |
| ----------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `diff`, with its `exact` option and `yuga.DiffOptions`                  | `diff` (`yugajs/addons/diff`)            | no `diff` method (a type error on that factory)                                                                                                                              |
| Locales built from any BCP 47 tag through `Intl`, merging a partial one | `locales` (`yugajs/addons/locales`)      | `yuga.locale("fr")` and `.locale("fr")` return `null` and keep the current locale. `en` and registered locale objects still work. In development, a warning names the addon. |
| `offsetName`, and the time zone's name in `toString()`                  | `zoneNames` (`yugajs/addons/zone-names`) | `toString()` of a date in a named time zone ends at the offset, `Mon Dec 21 2026 10:00:00 GMT+0200`, the same in every engine. `toUTCString` is unchanged.                   |

To migrate, install what you use:

```ts
import { yuga as base } from "yugajs";
import { diff, locales, zoneNames } from "yugajs/addons";

export const yuga = base.with(diff, locales, zoneNames);
```

- Addons that need them install them: `chronology` (and `customChronology`) installs `locales`, which reads the calendar of a locale tag (`"he-u-ca-hebrew"`); `shift`, `relativeTime`, `interval` and `customChronology` install `diff`; `advancedFormat` (its `z` and `zzz` tokens) and `recurrence` (`humanize`) install `zoneNames`.
- The Day.js codemod (`yugajs-codemod`) always installs `diff` in the module it writes, `locales` when the code switches a locale by a tag or imports a Day.js locale, and `zoneNames` for `offsetName()` and the `timezone` plugin.
- `yuga.$.valueOfAdd`, `yuga.$.lazy` and `yuga.$.resolveLocale` are new members of `yuga.$` for addons.
