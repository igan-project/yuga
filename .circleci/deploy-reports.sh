#!/usr/bin/env bash
# Publishes `packages/yugajs/site/` (the vitest-report pages) to the `igan-reports` R2 bucket, served at
# https://vitest.igan.dev/yuga/ by atmospherics' `igan-reports` Worker:
#
# - Every commit's reports at `/<sha>/`, and `/<short sha>/` redirects to them.
# - main's latest reports at the root, as well: `--latest-on-main`, given once the page is whole
#   (`deploy-benchmarks`, see `ci.yml`). Without it (`deploy-reports`, the tests' page) the root keeps
#   the last whole page.
# - The Worker removes per-commit reports older than 30 days.
#
# The codemod's report (`packages/codemod/site/`) goes to https://vitest.igan.dev/yuga-codemod/ the
# same way, from `deploy-reports` only: it has no benchmarks, so it's whole there, and main's is its
# latest.
set -euo pipefail

# NOTE: The credentials come from the `igan-reports` context. A forked pull request's workflow waits
# for a maintainer's approval (`approve-fork`, see `ci.yml`) and the job then has the approver's
# permissions, so it has them too. Without them (the approval's permissions missed the context) the
# reports aren't published, off main.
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

"$(dirname "$0")/upload-reports.sh" yuga "${CIRCLE_SHA1:?}" packages/yugajs/site ${latest}

if [ "${1-}" != "--latest-on-main" ]; then
  latest=""
  if [ "${CIRCLE_BRANCH:-}" = "main" ]; then latest="--latest"; fi

  "$(dirname "$0")/upload-reports.sh" yuga-codemod "${CIRCLE_SHA1}" packages/codemod/site ${latest}
fi
