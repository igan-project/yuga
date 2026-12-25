# @yugajs/codemod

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
