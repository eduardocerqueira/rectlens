#!/usr/bin/env bash
# Everything the CI gate runs, in order. Run it before opening a PR.
source "$(dirname "$0")/lib.sh"
"$ROOT/scripts/setup.sh"
"$ROOT/scripts/lint.sh"
"$ROOT/scripts/test.sh"
"$ROOT/scripts/build.sh"
