---
"yugajs": minor
---

**Breaking:** the input plugins and extensions are merged, and `pluralGetSet` is removed. The old entries are removed with no aliases, so each needs one import and one `with` entry instead of several.

| Before                                                                                                                                                                                                                               | After                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| `arraySupport` from `yugajs/extension/array-support`, `bigIntSupport` from `yugajs/extension/big-int-support`, `objectSupport` from `yugajs/extension/object-support`, `plainDateSupport` from `yugajs/extension/plain-date-support` | `inputs` from `yugajs/addons/inputs`     |
| `pluralGetSet` from `yugajs/extension/plural-get-set` (`minutes()`, `years(2020)`)                                                                                                                                                   | removed: use `minute()` and `year(2020)` |

```ts
// Before
import { yuga } from "yugajs";
import { arraySupport } from "yugajs/extension/array-support";
import { objectSupport } from "yugajs/extension/object-support";

yuga.extend(arraySupport);
yuga.extend(objectSupport);

// After
import { yuga as base } from "yugajs";
import { inputs } from "yugajs/addons/inputs";
const yuga = base.with(inputs);
```

- `inputs` reads arrays, BigInt values, plain objects, `Temporal.PlainDate` and `Temporal.PlainDateTime`, and sets, adds and subtracts by object (`add({ months: 1, days: 1 })`). A factory with it accepts all of those kinds of input.
- `pluralGetSet` only added Day.js's plural aliases (`minutes()` for `minute()`), which yuga's API doesn't have. The codemod leaves the plugin with a TODO.
- The codemod maps the Day.js plugins `arraySupport`, `bigIntSupport` and `objectSupport` to `inputs`.
