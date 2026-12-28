# @yugajs/codemod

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
