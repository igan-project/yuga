#!/usr/bin/env bash
# Publishes `site/` (the vitest-report pages) to the `igan-reports` R2 bucket, served at
# https://vitest.igan.dev/yuga/ by atmospherics' `igan-reports` Worker:
#
# - Every commit's reports at `/<sha>/`, and `/<short sha>/` redirects to them.
# - main's latest reports at the root, as well: `--latest-on-main`, given once the page is whole
#   (`deploy-benchmarks`, see `ci.yml`). Without it (`deploy-reports`, the tests' page) the root keeps
#   the last whole page.
# - The Worker removes per-commit reports older than 30 days.
set -euo pipefail

# NOTE: The credentials come from the `igan-reports` context, which CircleCI doesn't pass to forked
# pull requests. A maintainer approves a fork's commit with the `publish-reports` label (see
# `.github/workflows/fork-reports.yaml`).
if [ -z "${R2_ACCESS_KEY_ID:-}" ]; then
  if [ "${CIRCLE_BRANCH:-}" != "main" ]; then
    echo "No R2 credentials (a forked pull request?), the reports aren't published."
    exit 0
  fi
  echo "The igan-reports context isn't on the deploy-reports job." >&2
  exit 1
fi

latest=""
if [ "${1-}" = "--latest-on-main" ] && [ "${CIRCLE_BRANCH:-}" = "main" ]; then latest="--latest"; fi

"$(dirname "$0")/upload-reports.sh" yuga "${CIRCLE_SHA1:?}" site ${latest}
