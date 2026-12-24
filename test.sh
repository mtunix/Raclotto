#!/usr/bin/env bash
# Runs single tests of either side, by file, folder or module. It takes no options, as an agent may run it unasked and
# the runners' options can run other files and delete folders.
#   ./test.sh back/test/integration/test_pan_roll.py back.test.unit.test_version
#   ./test.sh front/src/model/diet.test.ts front/src/locales
set -euo pipefail
cd "$(dirname "$0")"

modules=() files=()
for arg in "$@"; do
  if [[ $arg =~ ^back/test/[A-Za-z0-9_/]+\.py$ && -f $arg ]]; then
    arg=${arg%.py}
    modules+=("${arg//\//.}")
  elif [[ $arg =~ ^back\.test(\.[A-Za-z0-9_]+)+$ ]]; then
    modules+=("$arg")
  elif [[ $arg =~ ^front/src(/[A-Za-z0-9_][A-Za-z0-9_.-]*)+/?$ && -e $arg ]]; then
    files+=("${arg#front/}")
  else
    echo "test.sh: no test of this repository: $arg" >&2
    exit 2
  fi
done
[ $# -gt 0 ] || { sed -n '2,5s/^# \{0,1\}//p' "$0" >&2; exit 2; }

code=0
if [ ${#modules[@]} -gt 0 ]; then venv/bin/python -m unittest "${modules[@]}" || code=1; fi
if [ ${#files[@]} -gt 0 ]; then (cd front && npx --no-install vitest run --maxWorkers=2 "${files[@]}") || code=1; fi
exit $code
