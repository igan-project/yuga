#!/usr/bin/env bash
# NOTE: Run from the library's folder (`packages/yugajs`), the paths here are relative to it.
# One machine's share of the benchmarks, in the `benchmarks` job (`parallelism`, see `ci.yml`).
# Each machine measures whole files, so the libraries a file compares are measured on the same
# machine. `benchmarks-report` merges the machines' folders into the page.
#
#   benchmarks.sh key       Picks this machine's files and writes `.benchmarks-key`, the cache key.
#   benchmarks.sh run       Measures, then profiles, the files into `.benchmarks/shard-<index>`.
#   benchmarks.sh timings   Writes the files' times for `circleci tests split` next time.
#
# NOTE: Benchmarks only change with what they run: the bundle, the benchmarks, the libraries they
# compare against and Node.js. A commit that changes none of them (docs, tests, CI) reuses the
# reports of the last commit that measured the same files, instead of measuring them again.
set -euo pipefail

index="${CIRCLE_NODE_INDEX:-0}"
out=".benchmarks/shard-${index}"
cached=".benchmarks-cache"

case "${1-}" in
  key)
    # NOTE: Split by the times the last runs stored (`timings`), by name before there are any.
    circleci tests glob "benchmarks/*.bench.ts" \
      | circleci tests split --split-by=timings --timings-type=filename > .benchmarks-files
    echo "This machine's benchmarks:"
    cat .benchmarks-files
    {
      cat .benchmarks-files
      find dist -type f | sort | xargs sha256sum
      git ls-files -s benchmarks vitest.config.ts ../../pnpm-lock.yaml
      node --version
    } > .benchmarks-key
    ;;
  run)
    mkdir -p "${out}"
    if [ -d "${cached}" ]; then
      echo "Reusing the benchmarks of $(node -p "require('./${cached}/meta.json').sha")."
      cp "${cached}"/* "${out}/"
      exit 0
    fi
    mapfile -t files < .benchmarks-files
    # NOTE: `|| true` so failed benchmarks are still published and listed on the page, a run with
    # failures isn't cached.
    passed=true
    REPORT=1 pnpm vitest bench --project="bundle (bench)" "${files[@]}" || passed=false
    # NOTE: A pass of its own after the measured one (profiling slows the code down), it writes
    # `site/profiles.json` and keeps `benchmarks.json`. The bundle is rebuilt with source maps so the
    # flame graphs show yugajs's own names.
    pnpm tsdown --sourcemap \
      && VITEST_REPORT_PROFILE=1 REPORT=1 pnpm vitest bench --project="bundle (bench)" "${files[@]}" \
      || passed=false
    cp site/benchmarks.json site/profiles.json site/meta.json site/index.html "${out}/" 2> /dev/null || true
    if [ "${passed}" = true ]; then
      mkdir -p "${cached}" && cp "${out}"/* "${cached}/"
    else
      # NOTE: `deploy-benchmarks` turns the pipeline red on it, after publishing the page.
      touch ".benchmarks/failed-${index}"
    fi
    ;;
  timings)
    # NOTE: One test case per file, its `file` and `time` are what `--split-by=timings` reads.
    mkdir -p test-results
    node -e '
      const { readFileSync, writeFileSync } = require("node:fs");
      const [from, to] = process.argv.slice(1);
      let files = [];
      try { files = JSON.parse(readFileSync(from, "utf8")).files; } catch {}
      const cases = files.map(({ path, duration = 0 }) =>
        `<testcase classname="benchmarks" name="${path}" file="${path}" time="${duration / 1000}"/>`);
      writeFileSync(to, `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites><testsuite name="benchmarks" tests="${cases.length}">${cases.join("")}</testsuite></testsuites>\n`);
    ' "${out}/benchmarks.json" "test-results/benchmarks-${index}.xml"
    ;;
  *)
    echo "Usage: benchmarks.sh key | run | timings" >&2
    exit 1
    ;;
esac
