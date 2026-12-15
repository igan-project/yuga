#!/usr/bin/env bash
# NOTE: The `coverage` job's uploads to Codecov. A failed download or upload fails the job: Codecov's
# `codecov/patch` and `codecov/project` statuses (100%, see `codecov.yml`) can only be trusted when the
# report arrived.
#
#   codecov.sh install                       Downloads the Codecov CLI to `./codecov` and verifies it.
#   codecov.sh upload <type> <flag> <file>   Uploads one report (`coverage` or `test_results`).
#
# Each upload is a step of its own with `when: always`, so one that fails doesn't skip the others.
# Without a report (a job that failed before writing it) it's skipped, that job fails on its own.
#
# NOTE: A forked pull request has no token (see `ci.yml`). Codecov takes a public repository's upload
# without one when the branch is unprotected, a name with a `:`
# (https://docs.codecov.com/docs/codecov-tokens), so it's `<fork's owner>:<branch>`.
set -uo pipefail

case "${1-}" in
  install)
    # NOTE: The orb's download and checks: the SHA-256 sums signed with Codecov's key.
    url=https://cli.codecov.io/latest/linux/codecov
    if ! curl -fsSL --retry 5 --retry-all-errors -o codecov "$url" \
      || ! curl -fsSL --retry 5 --retry-all-errors -o codecov.SHA256SUM "$url.SHA256SUM" \
      || ! curl -fsSL --retry 5 --retry-all-errors -o codecov.SHA256SUM.sig "$url.SHA256SUM.sig" \
      || ! curl -fsSL --retry 5 --retry-all-errors -o codecov.asc https://keybase.io/codecovsecops/pgp_keys.asc; then
      echo "Couldn't download the Codecov CLI, nothing is uploaded."
      rm -f codecov
      exit 1
    fi
    # NOTE: A download that doesn't match its signature fails the job, that isn't an outage.
    if ! { gpg --no-default-keyring --keyring ./codecov.gpg --import codecov.asc \
      && gpg --no-default-keyring --keyring ./codecov.gpg --verify codecov.SHA256SUM.sig codecov.SHA256SUM \
      && sha256sum -c codecov.SHA256SUM; }; then
      rm -f codecov
      echo "The Codecov CLI doesn't match its signature."
      exit 1
    fi
    chmod +x codecov
    ./codecov --version
    ;;
  upload)
    type="$2" flag="$3" file="$4"
    [ -x ./codecov ] || { echo "No Codecov CLI, $file isn't uploaded."; exit 1; }
    [ -f "$file" ] || { echo "No $file, nothing to upload."; exit 0; }
    args=(upload-coverage --disable-search --report-type "$type" --file "$file" --flag "$flag" --fail-on-error)
    if [ -n "${CODECOV_TOKEN-}" ]; then
      echo "Uploading with the token."
      args+=(--token "$CODECOV_TOKEN")
    elif [ -n "${CIRCLE_PR_USERNAME-}" ]; then
      echo "Uploading without a token (a forked pull request)."
      args+=(--branch "$CIRCLE_PR_USERNAME:$CIRCLE_BRANCH")
    else
      echo "No CODECOV_TOKEN, Codecov may refuse the upload."
    fi
    ./codecov "${args[@]}" || { echo "The upload of $file failed."; exit 1; }
    ;;
  *)
    echo "Usage: codecov.sh install | upload <type> <flag> <file>" >&2
    exit 1
    ;;
esac
