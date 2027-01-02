# @yugajs/codemod

## 0.2.0

<details>
<summary>Minor Changes (4)</summary>

- 3bf3b50: The codemod writes yugajs's field properties and `set()`: `d.year()` becomes `d.year`, `d.month()` becomes `d.month - 1`, `d.date()` becomes `d.day`, `d.month(0)` becomes `d.set("month", 1)`, and objects and arrays passed as dates count months from 1. Where it can't keep Day.js's result it leaves a TODO; the README lists the cases, and the values it doesn't look at.
- 01e0cf8: The codemod works with yugajs's types for invalid dates: the module's `Yuga` type is a valid date. In TypeScript projects, the places that use a date which may be invalid are now type errors to check. The summary and the README say how. A rerun updates the `Yuga` type of a module an earlier version wrote.
- 0d845a5: The codemod keeps Day.js's UTC text and JSON of a date, since yugajs writes the local time with the zone: `toJSON()` becomes `toISOString()`, `toString()`, `toLocaleString()`, `String(date)` and template literals use `toUTCString()`, and a date written in `JSON.stringify` is converted too. It rewrites a value that is a date in every case the file shows (a variable, a ternary or `||`, an element of a `Dayjs[]`, a function of the file, a value destructured out of a typed one, React's state and refs). What it can't keep, such as a value that is a date in some cases only, gets a TODO, and the summary names the files where it couldn't tell whether a date becomes text or JSON, such as one handed to an unknown function.
- 9b9630f: `--upgrade` moves a project from yugajs 0.5 to 0.6: it rewrites field calls to properties, months and weekdays in the new numbering, `defineAddon` to its object form and the renamed paths and types, and lists the calls that may now give another result without an error. A month or day that may be past its range gets a TODO, since 0.6 no longer rolls it over.

</details>

<!-- -->

## 0.1.2

<details>
<summary>Patch Changes (1)</summary>

- dc32f71: Running the codemod on a project folder leaves dot folders and ignored build output (`dist`, `build`, `coverage`; outside a git work tree all folders of these names) alone, and a later run adds to the module an earlier one wrote in the folder of the files that import it, or above, instead of writing a second. On dates it recognizes it adds a TODO for `"date"` as a unit of `add`, `subtract` and `diff`, and for `Q` and `Do` in a literal format where Day.js prints something else.

</details>

<!-- -->

## 0.1.1

<details>
<summary>Patch Changes (4)</summary>

- c3e2d3e: The import of the configured module now has the extension a `node16` or `nodenext` project needs, and a second run no longer repeats a TODO on re-exported Day.js types.
- b33f2be: In a monorepo each package that imports Day.js now gets its own `yuga` module, so no converted import leaves its package, and re-exported Day.js types name the yuga types that replace them.
- 20a0451: Files that import Day.js through your own modules are now converted or get a TODO, `x instanceof dayjs` becomes `yuga.isYuga(x)`, a re-exported `Dayjs` type becomes `Yuga`, and a TypeScript project gets `yuga.ts`.
- fb4eb3a: A file with a string as an export name (`export { dayjs as "my dayjs" }`), or with `locale(...args, object)`, is migrated instead of failing: what can't be rewritten stays, with a TODO.

</details>

<!-- -->

## 0.1.0

<details>
<summary>Minor Changes (1)</summary>

- 0c48543: The first release of the codemod from Day.js to yugajs. It rewrites the imports, the plugin setup and
  the types, and leaves a `// TODO(yuga):` comment where yuga behaves differently. It writes code for
  yugajs 0.5.

  ```sh
  npx @yugajs/codemod <paths> --dry
  ```

  `--dry` shows what would change and writes nothing. Without it the files are rewritten in place.

</details>
