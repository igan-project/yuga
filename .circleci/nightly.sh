#!/usr/bin/env bash
# The nightly run (the `nightly` workflow of `ci.yml`, or locally): the unit tests on other days, in
# other time zones, with other fast-check seeds and in a shuffled order, each failing test retried.
# A failure that depends on the day, the time zone, the seed or the order is a bad test (or a bug),
# one that passes on a retry is flaky: `.circleci/junit.ts` reports it to Test Insights.
#
#   .circleci/nightly.sh [time zone] [YYYY-MM-DD]
#
# The time zone is `America/New_York` (the one of every other run) by default, the date today's (in
# UTC). The date picks everything else, so a night is replayed by passing its date: the seeds and the
# "now"s below, which are each run's first lines. In New York the "now"s are the 7 days from the date
# (one of each weekday, at an hour the date picks), a leap day and New York's spring forward (03:30,
# just after 02:00 is skipped). The other time zones run the first, the leap day and the spring
# forward only (the matrix stays about 30 minutes in all).
#
# Every run writes JUnit to `test-results/nightly/` (`store_test_results`). The exit code is 1 when
# a run failed (after its retries).
set -uo pipefail

zone="${1:-America/New_York}"
day="${2:-$(date -u +%F)}"
base="${day//-/}"
out="test-results/nightly/${zone//\//-}"

# NOTE: Node.js does the date math, `date` differs between Linux and macOS (and macOS's Bash 3 has no
# `mapfile`).
nows=()
while read -r line; do nows+=("$line"); done < <(node -e '
  const [day, base] = process.argv.slice(1);
  const start = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(start)) process.exit(1);
  const first = start + (Number(base) % 24) * 36e5 + (Number(base) % 60) * 6e4;
  const days = process.argv[3] === "America/New_York" ? 7 : 1;
  for (let i = 0; i < days; i++) console.log(new Date(first + i * 864e5).toISOString());
  console.log("2028-02-29T12:00:00.000Z");
  console.log("2026-03-08T07:30:00.000Z");
' "$day" "$base" "$zone")

# NOTE: A date Node.js can't read lists no "now" (and would run nothing, and pass).
if [[ ! "$day" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || [ "${#nows[@]}" -lt 3 ]; then
  echo "nightly.sh: \"$day\" isn't a date (YYYY-MM-DD)." >&2
  exit 2
fi

failed=0

for index in "${!nows[@]}"; do
  now="${nows[$index]}"
  seed=$((base * 10 + index))
  name="$(printf '%02d' "$index")-${now:0:10}"

  echo
  echo "== Nightly run $((index + 1))/${#nows[@]}: YUGA_TZ=$zone YUGA_NOW=$now FC_SEED=$seed --sequence.seed=$seed"
  echo "   Replay: YUGA_TZ=$zone YUGA_NOW=$now FC_SEED=$seed pnpm vitest run --project=unit --sequence.shuffle.files --sequence.shuffle.tests --sequence.seed=$seed"

  YUGA_TZ="$zone" YUGA_NOW="$now" FC_SEED="$seed" FLAKY_JUNIT_FILE="$out/$name-flaky.xml" \
    pnpm vitest run --project=unit \
    --sequence.shuffle.files --sequence.shuffle.tests --sequence.seed="$seed" \
    --retry=2 \
    --reporter=default --reporter=./.circleci/junit.ts \
    --outputFile.junit="$out/$name.xml" ||
    failed=1
done

exit "$failed"
