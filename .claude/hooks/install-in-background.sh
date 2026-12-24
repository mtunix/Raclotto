#!/usr/bin/env bash
# SessionStart: installs what a new checkout or a cloud session lacks, so that it can run its checks. That takes
# minutes, so it runs detached, where no timeout and no end of the session stops it halfway. What this prints
# reaches the agent before the first prompt.
cd "$(dirname "$0")/../.." || exit 0
./setup.sh --check --quiet >/dev/null 2>&1 && exit 0

# Installing anew would pull the packages from under a server or a test that runs on them.
if [ -e venv ] && [ -e front/node_modules ]; then
  echo "venv/ or front/node_modules is out of date. Run ./setup.sh when nothing is running on them."
  exit 0
fi

log=$(mktemp "${TMPDIR:-/tmp}/raclotto-setup.XXXXXX") || exit 0
setsid ./setup.sh --quiet </dev/null >"$log" 2>&1 &
setup=$!
# What stops it at once, such as a missing Node, no waiting will mend.
sleep 2
if ! kill -0 "$setup" 2>/dev/null; then
  if ! wait "$setup"; then
    echo "./setup.sh can't install what this checkout lacks; tell the user:"
    tail -n 5 "$log"
  fi
  exit 0
fi
cat <<EOF
venv/ or front/node_modules is missing. ./setup.sh is installing them in the background, which can take
minutes; until it is done, tests, linters, ./check.sh and ./dev.sh fail. Running ./setup.sh waits for it, finishes what
is left and says "Ready." when everything is there. Give it a timeout of ten minutes. Its output so far: $log
EOF
exit 0
