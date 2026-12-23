---
"yugajs": minor
---

**Breaking:** extensions and plugins are now one kind of import, **addons**, and the import paths change. The old paths are removed with no aliases.

| Before                                                                                       | After                                                                                               |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `yugajs/extension/<name>`                                                                    | `yugajs/addons/<name>`                                                                              |
| `yugajs/plugin/<name>`                                                                       | `yugajs/addons/<name>`                                                                              |
| `localeDataExtension` from `yugajs/extension/locale-data`                                    | `localeData` from `yugajs/addons/locale-data`, which adds both the instance and the factory methods |
| `templateFor` from `yugajs/extension/localized-format`                                       | `yugajs/addons/shared`                                                                              |
| `intlNameOf`, `rtfOf`, `unitWords` and `relativeWords` from `yugajs/extension/relative-time` | `yugajs/addons/shared`                                                                              |
| `weekYear` from `yugajs/extension/weeks`                                                     | `yugajs/addons/shared`                                                                              |

- `yugajs/addons` is one entry of every addon, as named exports: `import { recurrence, duration } from "yugajs/addons"`. A bundler keeps only the addons you use, each costs what it does through its own `yugajs/addons/<name>`. Without a bundler (Node.js, a test runner, a CDN) it loads all of them, use `yugajs/addons/<name>` there.
- `yugajs/addons/shared` is the code addons share, public for addons of your own: `templateFor`, `intlNameOf`, `rtfOf`, `unitWords`, `relativeWords` and `weekYear`. The addons share the same code, and import each other only when one depends on the other (`duration` for `duration-format`, `interval` and `precise-diff`).
- The types of `yugajs/addons/custom-chronology` are renamed so they don't read like the `calendar` addon's: `Calendar`, `CalendarDate`, `CalendarFields` and `CalendarNames` are `CustomChronology`, `CustomChronologyDate`, `CustomChronologyFields` and `CustomChronologyNames`.
