#!/usr/bin/env bash
# The nightly run's way (`vitest.nightly.config.ts`) on the unit test files a pull request adds or
# changes, or whose module it changes (the `nightly-preview` job of `ci.yml`): other days, other
# time zones, other fast-check seeds, a shuffled order. Unlike the nightly, no retries: a test that
# only passes on a retry fails the job. Each time zone runs on a random night.
#
# Which files (`git diff` against the merge base with `origin/main`):
# - `tests/unit/**/*.test.ts` added, changed or renamed (not deleted).
# - `src/addons/<name>/**`: `tests/unit/<name>*.test.ts`.
# - `src/<name>.ts`: `tests/unit/<name>*.test.ts`, plus the tests that import it (by their text, so
#   a test named otherwise is found: `to-array` is tested in other files).
# - `src/helpers/**`: the tests that import it, by its path (addons import `yugajs/helpers`).
# - `src/index.ts`, `internal.ts`, `addons/index.ts`, `declarations/*`: the core's own files (`core`
#   below).
# - A helper of `tests/unit` (`helpers.ts`...): the tests that import it. `setup.ts` and the Vitest
#   configs reach everything: a notice, only the nightly runs it all.
# Run from the library's folder (`packages/yugajs`), the paths above are relative to it (`git diff --relative`).
# `PR_NIGHTLY_DRY=1` prints the files and stops. `PR_NIGHTLY_BASE` replaces the base (a ref).
set -euo pipefail

# NOTE: A change to `index.ts` or `internal.ts` reaches everything, these are the tests of the core
# itself.
core=(api core-hooks create-fast-path sanity parse)
# NOTE: UTC (what most machines run), and the two nightly zones that differ the most from it and
# from each other: a 45-minute offset (+12:45/+13:45) and a 30-minute DST (+10:30/+11), both in the
# southern hemisphere, so their transitions are in the other season.
zones=(UTC Pacific/Chatham Australia/Lord_Howe)

base="${PR_NIGHTLY_BASE:-origin/main}"

# NOTE: A shallow, single-branch checkout has no `origin/main` and not the merge base: fetch the
# branch into its ref (an explicit refspec), and unshallow so the merge base is reachable.
if [ -z "${PR_NIGHTLY_BASE:-}" ]; then
  git fetch -q --no-tags origin +refs/heads/main:refs/remotes/origin/main || echo "Warning: could not fetch main."

  if [ "$(git rev-parse --is-shallow-repository)" = true ]; then
    git fetch -q --no-tags --unshallow origin +refs/heads/main:refs/remotes/origin/main || echo "Warning: could not unshallow."
  fi
fi

if ! git rev-parse -q --verify "$base" > /dev/null; then
  echo "Error: no $base to diff against."
  exit 1
fi

if ! mergeBase="$(git merge-base "$base" HEAD 2> /dev/null)"; then
  # NOTE: Not silent: the diff against the tip of main also holds what main changed since the branch
  # left it, so it may run more files than the pull request's.
  echo "Warning: no merge base with $base, diffing against $base itself."
  mergeBase="$(git rev-parse "$base")"
fi

files=()

add() {
  local file
  for file in "$@"; do
    [ -f "$file" ] || continue
    case " ${files[*]-} " in *" $file "*) ;; *) files+=("$file") ;; esac
  done
}

# NOTE: The test files that import a module or a helper (a regular expression on their text), so no
# list of names can drift: `@/addons/to-array/index.js` is found by its directory, whatever the
# test is called.
addImporters() {
  local file
  # NOTE: `from "…"`, `import "…"`, `import("…")` and `vi.mock("…")`, either quote, `$1` is the path.
  local pattern="(from|import|vi\\.mock|vi\\.doMock)[[:space:]]*\\(?[[:space:]]*[\"']$1[\"']"
  while IFS= read -r file; do add "$file"; done < <(grep -rlE --include='*.test.ts' "$pattern" tests/unit 2> /dev/null || true)
}

addCore() {
  local name
  for name in "${core[@]}"; do add "tests/unit/$name.test.ts"; done
}

# NOTE: Captured first so that a failing `git diff` stops the script (`set -e`).
changed="$(git diff --relative --name-only --diff-filter=AMR "$mergeBase" HEAD)"

while IFS= read -r path; do
  case "$path" in
    tests/unit/*.test.ts) add "$path" ;;
    tests/unit/setup.ts | vitest.*.ts)
      echo "Notice: $path reaches every test, only the nightly covers it."
      ;;
    tests/unit/*.ts)
      name="${path#tests/unit/}"
      addImporters "\\.{1,2}/([^\"']*/)?${name%.ts}(\\.js)?"
      ;;
    src/addons/*/*)
      name="${path#src/addons/}"
      add tests/unit/"${name%%/*}"*.test.ts
      addImporters "[^\"']*addons/${name%%/*}(/[^\"']*)?"
      ;;
    src/helpers/*)
      add tests/unit/helpers*.test.ts
      addImporters "[^\"']*helpers(/[^\"']*)?"
      ;;
    src/index.ts | src/internal.ts | src/utils.ts | src/observe.ts | src/addons/index.ts | src/declarations/*)
      addCore
      ;;
    src/*.ts)
      name="${path#src/}"
      add tests/unit/"${name%.ts}"*.test.ts
      addImporters "@/${name%.ts}(\\.js)?"
      ;;
  esac
done <<< "$changed"

if [ "${#files[@]}" -eq 0 ]; then
  echo "No unit test file added or changed, and no module of one changed: nothing to run."
  exit 0
fi

echo "Unit test files to run (${#files[@]}), changed against $(git rev-parse --short "$mergeBase"):"
printf '  %s\n' "${files[@]}"

if [ -n "${PR_NIGHTLY_DRY:-}" ]; then exit 0; fi

# NOTE: A night in the next year: the instants and seeds come from it (`nightBase`), so each zone
# has its own "now"s and fast-check seeds. The nightly's own are today's.
night() {
  node -e 'console.log(new Date(Date.now() + Math.floor(Math.random() * 366) * 864e5).toISOString().slice(0, 10))'
}

status=0
mkdir -p test-results/nightly-preview

for zone in "${zones[@]}"; do
  night="$(night)"
  echo
  echo "=== $zone, night $night ==="
  echo "Replay: YUGA_NIGHT=$night YUGA_ZONE=$zone pnpm test:nightly --retry=0 $(printf '%q ' "${files[@]}")"
  # NOTE: `vitest.nightly.config.ts` prints the instants and the seeds (its replay lacks the files and
  # `--retry=0`, the line above has them). `CIRCLECI` and the token are unset: the config adds the
  # Flakiness.io reporter when `CIRCLECI` is set, and this job reports nothing there (and opens no
  # issue, `issues.ts` is the nightly's). `--retry=0` replaces the config's 2.
  env -u CIRCLECI -u FLAKINESS_ACCESS_TOKEN -u FLAKINESS_TITLE \
    YUGA_NIGHT="$night" YUGA_ZONE="$zone" \
    pnpm test:nightly --retry=0 \
    --outputFile.junit="test-results/nightly-preview/${zone//\//-}.xml" "${files[@]}" || status=$?
done

exit "$status"
