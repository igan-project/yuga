---
"yugajs": patch
---

Core's types now match what core does: each call type-checks exactly when it works. **Breaking, types only:**

- `format` and `strict` are no longer options of `yuga(parsable, options)`, and the format calls (`yuga(text, format, locale?, strict?)`, `yuga.tz(text, format, zone)` and `yuga.utc(text, format?, locale?, strict?)`) are no longer core's. They did nothing without `customParseFormat` (the date was invalid). They are typed by `yugajs/addons/custom-parse-format`, and with it every one of those calls type-checks as before, `yuga.tz` now takes a list of formats like the others.
- Units take every spelling that works in upper case too (`"H"`, `"S"`, `"W"`, `"Y"`, `"MS"`, `"MONTHS"`, `"ISOWEEK"`), the types list lower, Capitalized and UPPER case spellings and the runtime takes any case. The week spellings are still gated by the `weeks` addon in `get` and `set`.
- `add` and `subtract` take a `bigint`, in core and in `yugajs/addons/inputs`.
- `instance.constructor` is typed as the class, so `instance.constructor.f` (the way back to the factory) is no longer an error.
- `yuga.with([addon, config])` takes a `config` that may be `undefined` when the addon's config accepts it.
- `yuga.$.previous(name)` is typed by the method it names: `{ f: Yuga[name] | undefined }`, and only a method's name is accepted.
- `yuga.$.handlers` is typed by constructor: the `add` and `set` handlers of a constructor get its instances as the value, not `never`.
- `yuga.$.number` takes a number, bigint, string, `null`, `undefined` or something with a `valueOf` that returns a number (a duration, an instance), not any object.
- `Fields.Values` of `yugajs/declarations/internal` has no `w` (it is a getter only the `weeks` addon adds, and is `number | undefined` there), and the `static $`, `s` and `a` of the exported `Yuga` class are no longer in the published types (`f` stays).
- The published types reference TypeScript's `esnext.temporal` lib, so an app on `lib: ["ES2022"]` no longer gets "Cannot find namespace 'Temporal'" (or `any` with `skipLibCheck`). The README says which `lib` to use.
- The JSDoc of `with` no longer says a value outside the types (a bare object, a number) never throws: it may.
