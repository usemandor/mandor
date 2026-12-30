#!/usr/bin/env bash
# The apps as the hosted Linux runners open them: the free cases three windows at a time, then
# the measured ones alone, in both apps. The arguments are Playwright filters; none is every case.
set -euo pipefail

for group in libre medida; do
    for app in async sync; do
        MANDOR_E2E_CASES="$group" xvfb-run -a npm run e2e -w "apps/$app" -- --pass-with-no-tests "$@"
    done
done
