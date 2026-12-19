#!/usr/bin/env bash
# The nightly run's way (`vitest.nightly.config.ts`) on the unit test files a pull request adds or
# changes, or whose module it changes (the `nightly-preview` job of `ci.yml`): other days, other
# time zones, other fast-check seeds, a shuffled order. Unlike the nightly, no retries: a test that
# only passes on a retry fails the job. Each time zone runs on a random night.
#
# Which files (`git diff` against the merge base with `origin/main`):
# - `tests/unit/**/*.test.ts` added, changed or renamed (not deleted).
# - `src/plugin/<name>/**` and `src/extension/<name>/**`: `tests/unit/<name>*.test.ts`.
# - `src/<name>.ts` (the core): `tests/unit/<name>*.test.ts`, and for `index.ts` and `internal.ts`
#   the core's own files (`core` below).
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

if ! git rev-parse -q --verify "$base" > /dev/null; then
  git fetch -q --no-tags origin main
fi

if [ "$(git rev-parse --is-shallow-repository)" = true ]; then
  git fetch -q --no-tags --unshallow origin
fi

mergeBase="$(git merge-base "$base" HEAD)"
files=()

add() {
  local file
  for file in "$@"; do
    [ -f "$file" ] || continue
    case " ${files[*]-} " in *" $file "*) ;; *) files+=("$file") ;; esac
  done
}

while IFS= read -r path; do
  case "$path" in
    tests/unit/*.test.ts) add "$path" ;;
    src/plugin/*/* | src/extension/*/*)
      name="${path#src/*/}"
      add tests/unit/"${name%%/*}"*.test.ts
      ;;
    src/index.ts | src/internal.ts)
      for name in "${core[@]}"; do add "tests/unit/$name.test.ts"; done
      add "tests/unit/${path#src/}"
      ;;
    src/*.ts)
      name="${path#src/}"
      add tests/unit/"${name%.ts}"*.test.ts
      ;;
  esac
done < <(git diff --name-only --diff-filter=AMR "$mergeBase" HEAD)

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
  echo "Replay: YUGA_NIGHT=$night YUGA_ZONE=$zone pnpm test:nightly --retry=0 ${files[*]}"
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
