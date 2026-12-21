---
"yugajs": minor
---

**Breaking:** the input addons are merged, `subscribable` joins `observable`, and `pluralGetSet` is removed. The old entries are removed with no aliases, so each needs one import and one `with` entry instead of several.

| Before                                                                                                                                                                                                                   | After                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `arraySupport` from `yugajs/addons/array-support`, `bigIntSupport` from `yugajs/addons/big-int-support`, `objectSupport` from `yugajs/addons/object-support`, `plainDateSupport` from `yugajs/addons/plain-date-support` | `inputs` from `yugajs/addons/inputs`         |
| `subscribable` from `yugajs/addons/subscribable`                                                                                                                                                                         | `observable` from `yugajs/addons/observable` |
| `pluralGetSet` from `yugajs/addons/plural-get-set` (`minutes()`, `years(2020)`)                                                                                                                                          | removed: use `minute()` and `year(2020)`     |

```ts
// Before
import { arraySupport } from "yugajs/addons/array-support";
import { objectSupport } from "yugajs/addons/object-support";
const yuga = base.with(arraySupport, objectSupport);

// After
import { inputs } from "yugajs/addons/inputs";
const yuga = base.with(inputs);
```

- `inputs` reads arrays, BigInt values, plain objects, `Temporal.PlainDate` and `Temporal.PlainDateTime`, and sets, adds and subtracts by object (`add({ months: 1, days: 1 })`). A factory with it accepts all of those kinds of input.
- `observable` also adds `subscribe`, which the `subscribable` addon did. `interval` and `recurrence` are unchanged.
- `pluralGetSet` only added Day.js's plural aliases (`minutes()` for `minute()`), which yuga's API doesn't have. The codemod leaves the plugin with a TODO.
- The codemod maps the Day.js plugins `arraySupport`, `bigIntSupport` and `objectSupport` to `inputs`.
