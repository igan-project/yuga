#!/usr/bin/env bash
# `pnpm check:ci`, what CI runs before a push: the full Turbo check (`--force`, nothing replayed from
# the cache, the coverage thresholds included) and the browser project in Chromium, Firefox and WebKit.
#
# WebKit here is the machine's, CI's is Linux's (Playwright's image), and they disagree at times
# (Linux WebKit's Chinese months, see `chronology.test.ts`). To run CI's, with Docker:
#
#   docker run --rm -it -v "$PWD":/work -v /work/node_modules -w /work \
#     mcr.microsoft.com/playwright:v1.66.0-noble bash -c \
#     'npm i -g "$(node -p "require(\"./package.json\").packageManager.split(\"+\")[0]")" &&
#      pnpm install --frozen-lockfile && pnpm vitest run --project="browser (webkit)"'
#
# (`-v /work/node_modules` keeps the Linux packages apart from this machine's. The image's tag is the
# one in `ci.yml` and `nightly.yml`.) The nightly run is `pnpm test:nightly`, see
# `vitest.nightly.config.ts`.
set -euo pipefail

pnpm exec turbo run test test:coverage spell lint knip format:check typescript typescript:dist package:check build --force
pnpm --filter yugajs exec playwright install chromium firefox webkit
pnpm test:browser
