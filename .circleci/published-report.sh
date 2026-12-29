#!/usr/bin/env bash
# Downloads the data of the tests' page published for this commit (see `deploy-reports.sh`) into
# <folder>, for a labeled pull request's `benchmarks-report` to merge the benchmarks into:
#
#   published-report.sh <folder>
#
# The push's run may still be running, so it waits until the page is there.
#
# NOTE: The page comes from the pull request's own code, so it isn't trusted: only these three files
# are downloaded, no path or name is taken from them, and the job has no credentials. `merge` writes
# the rest of the page (and takes its settings from the benchmarks' `index.html`).
set -euo pipefail

folder="${1:?folder}"
sha="${CIRCLE_SHA1:?}"
if [[ ! "${sha}" =~ ^[0-9a-f]{40}$ ]]; then
  echo "A sha is 40 hex characters." >&2
  exit 1
fi

# NOTE: The Worker's own address, the same files as https://vitest.igan.dev/yuga/<sha>/, where
# igan.dev's bot protection may answer a CI's `curl` with a 403.
url="https://igan-reports.iganprojectcontact.workers.dev/yuga/${sha}"
# NOTE: The status is checked, as some builds of curl exit with 0 on a 404 when retrying.
get() {
  [ "$(curl --silent --show-error --fail --proto "=https" --max-time 120 --retry 2 --write-out '%{http_code}' "$@")" = 200 ]
}

# NOTE: A push's run takes well under this.
deadline=$((SECONDS + ${PUBLISHED_WAIT_SECONDS:-1800}))
# NOTE: The page's files are uploaded one by one, in no set order.
for file in meta.json tests.json sizes.json index.html report.js banner.svg; do
  until get --head --output /dev/null "${url}/${file}" 2> /dev/null; do
    if ((SECONDS >= deadline)); then
      echo "${url}/${file} still isn't there. The tests' page is published by the deploy-reports job of this commit's push: once it passed, rerun this job from failed." >&2
      exit 1
    fi
    echo "Waiting for ${url}/${file}"
    sleep 30
  done
done
# NOTE: For the upload of its other files to end, so it doesn't land over the page with the benchmarks.
sleep "${PUBLISHED_SETTLE_SECONDS:-30}"

mkdir -p "${folder}"
for file in meta.json tests.json sizes.json; do
  if ! get --max-filesize 100000000 --output "${folder}/${file}" "${url}/${file}"; then
    echo "Couldn't download ${url}/${file}." >&2
    exit 1
  fi
done
echo "Downloaded the tests' page of ${sha}."
