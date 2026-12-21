---
"yugajs": minor
---

**Breaking:** extensions and plugins are one kind of import, **addons**, and the import paths change. The old paths are removed with no aliases, and `yuga.extend` and `yuga.plug` work as before.

| Before                                                                                       | After                                                                                         |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `yugajs/extension/<name>`                                                                    | `yugajs/addons/<name>`                                                                        |
| `yugajs/plugin/<name>`                                                                       | `yugajs/addons/<name>`                                                                        |
| `yugajs/extension` (`defineExtension`)                                                       | `yugajs/addons`                                                                               |
| `yugajs/plugin` (`definePlugin`)                                                             | `yugajs/addons`                                                                               |
| `localeDataExtension` from `yugajs/extension/locale-data`                                    | `yugajs/addons/locale-data`: `localeData` and `localeDataExtension` are both exported from it |
| `templateFor` from `yugajs/extension/localized-format`                                       | `yugajs/helpers`                                                                              |
| `intlNameOf`, `rtfOf`, `unitWords` and `relativeWords` from `yugajs/extension/relative-time` | `yugajs/helpers`                                                                              |
| `weekYear` from `yugajs/extension/weeks`                                                     | `yugajs/helpers`                                                                              |

- `yugajs/addons` is one entry of every addon, as named exports: `import { tz, recurrence } from "yugajs/addons"`. A bundler keeps only the addons you use, each costs what it does through its own `yugajs/addons/<name>`. Without a bundler (Node.js, a test runner, a CDN) it loads all of them, use `yugajs/addons/<name>` there.
- `yugajs/helpers` is the code addons share, public for addons of your own: `templateFor`, `intlNameOf`, `rtfOf`, `unitWords`, `relativeWords` and `weekYear`. The addons import it from there, and import each other only when one depends on the other (`duration` for `duration-format`, `interval` and `precise-diff`).
- The types of `yugajs/addons/custom-chronology` are renamed so they don't read like the `calendar` addon's: `Calendar`, `CalendarDate`, `CalendarFields` and `CalendarNames` are `CustomChronology`, `CustomChronologyDate`, `CustomChronologyFields` and `CustomChronologyNames`.
