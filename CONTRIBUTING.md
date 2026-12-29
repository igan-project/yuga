# Contributing to yuga

Thanks for helping. yuga is a modern date and time API on the native `Temporal` API, with a Day.js-compatible API; most work is a bug fix, a Day.js difference, or an addon.

## Setup

You need Node.js 26 (`.nvmrc`; 26 has native `Temporal`) and [pnpm](https://pnpm.io).

```sh
pnpm install --frozen-lockfile
pnpm check
```

The repo is a pnpm workspace: `packages/yugajs` is the library (published as `yugajs`) and `packages/codemod` is the Day.js codemod (published as `@yugajs/codemod`). The scripts below run from the root. `README.md` and `LICENSE` are also copied into `packages/yugajs/`, which is what npm publishes: keep the copies equal to the root's (a test checks).

## Scripts

| Script            | What it does                                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| `pnpm test`       | Unit and bundle tests (Vitest).                                                                             |
| `pnpm test:raw`   | Unit tests only, without the bundle tests.                                                                  |
| `pnpm bench`      | Bundle benchmarks (Vitest bench).                                                                           |
| `pnpm check`      | Everything CI runs: tests, coverage, spell, lint, knip, format, types, build. Run it before a pull request. |
| `pnpm lint`       | oxlint, then a type-aware pass for promises that aren't awaited (`pnpm lint:fix` fixes what it can).        |
| `pnpm format`     | oxfmt, writes the files (`pnpm format:check` only checks).                                                  |
| `pnpm spell`      | cspell over the repo and `.changeset/`. Add real words to `.cspell.json`.                                   |
| `pnpm knip`       | Finds unused files, exports and dependencies.                                                               |
| `pnpm typescript` | `tsc` for the source and the tests.                                                                         |
| `pnpm build`      | Builds `packages/yugajs/dist/` with tsdown.                                                                 |

Filter tests with `pnpm test:raw -t "name"`, or pass a file path.

Benchmarks run on `main`. To run them on a pull request, add the label `benchmark` (again, after removing it, for a newer commit; not on a fork's pull request).

CircleCI doesn't build pull requests from forks on its own: a maintainer reads the diff and approves the workflows on the pull request to run CI on that commit (again after every push).

`packages/yugajs/tests/bundle/published/` checks the packed package the way an app uses it, after `pnpm build`: every entry alone, a library's emitted declarations, every unit spelling against the runtime, no `any` or `unknown`, the examples of the README and the doc comments, functions as callbacks, and TypeScript 5. `YUGA_PACKAGE=<tarball>` runs them on a published version. A change to the public types also changes `packages/yugajs/types-snapshot.txt`: run `pnpm --filter yugajs types:snapshot` and commit it.

## Changesets

Every change that affects users needs a changeset:

```sh
pnpm changeset
```

Pick `yugajs`, the bump (`patch` for a fix or speedup, `minor` for a feature or a break while we're below 1.0), and write one or two plain sentences about what changed for the user. Look at the files in `.changeset/` for the style. Docs-only and CI-only changes don't need one.

For words that a changeset can't carry, such as an intro paragraph or `### Breaking` and `### Faster` sections for a release, write them in `RELEASE_NOTES.md` (Markdown, under its comment) and merge that to `main`. Don't edit the "Version packages" pull request or the GitHub release by hand: the release action rebuilds the pull request on every run and takes the release text from `CHANGELOG.md`. When the pull request is built (`pnpm release:version`), `.github/release-notes.ts` moves the notes to the top of the new version in `CHANGELOG.md`, above the changesets sections, and clears `RELEASE_NOTES.md`; it also wraps each of those sections (`### Minor Changes` and the like) of the new version in a closed `<details>` with its item count, so the changelog entry stays short until opened. The notes show in the pull request body and in the GitHub release. They stay in `RELEASE_NOTES.md` until that pull request merges.

## Addons

Everything beyond core is an addon, an optional import so core stays small. Every addon is a folder of `packages/yugajs/src/addons/<name>/` with an `index.ts`, imported from `yugajs/addons/<name>` (or by name from `yugajs/addons`, which lists them all). It is made with `defineAddon` and installed with `yuga.with`, which returns a new factory (`const yuga = base.with(a, b)`). An addon adds to the instance class (new methods on `yuga()` values, like `isToday`), to the factory (functions on `yuga` itself, like `duration` or `recurrence`), or both.

Where Day.js has a plugin for it, match its behaviour. Put something in core only if almost every addon would have to depend on it (core is the engine: zones, fields, ISO parsing, add, getters); anything else is an addon, and an addon that uses another lists it in `dependencies`. Each one has a budget in `packages/yugajs/tests/bundle/size-budgets.json`, and its exported names (and those of its types) are in `packages/yugajs/src/addons/index.ts`, unique across addons. Code that addons share lives in `packages/yugajs/src/shared/` (not public API): an addon imports it from there, and imports another addon only when it depends on it.

## Project rules

- **Never throw, hang or crash**, even where Day.js throws. Bad input returns an invalid instance, `NaN`, `false` or `[]`.
- **APIs with no value return `null`**, not `undefined`.
- **Tests live with their module.** Add cases to the module's own test file in `packages/yugajs/tests/unit`; no cross-cutting test files.
- **Zone-dependent tests** use Day.js as the oracle for API behaviour and `Temporal` for offsets, DST and local mean time.
- **Core has a size budget**: brotli, `index` in `packages/yugajs/tests/bundle/size-budgets.json` is raised only to fit what core needs, and 10,000 B is the absolute limit. Addons may grow, but each has its own budget.
- **Pre-1.0, breaking changes remove the old API outright.** No deprecated aliases.

## Issues and discussions

- A bug, a feature or plugin request, or a Day.js difference: [open an issue](https://github.com/igan-project/yuga/issues/new/choose) and fill in the template (`.github/ISSUE_TEMPLATE`). Check the [Day.js parity](https://yuga.igan.dev/about/dayjs-parity/) page first: many differences are on purpose.
- A question or an idea to talk through first: [start a discussion](https://github.com/igan-project/yuga/discussions) (Q&A or Ideas).
- A security problem: report it [privately](https://github.com/igan-project/yuga/security/advisories/new), never in a public issue.

New here? Open a [discussion](https://github.com/igan-project/yuga/discussions) and say what you'd like to work on, and we'll point you at a good first change.
