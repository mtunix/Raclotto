#!/usr/bin/env bash
# Runs the dev backend (127.0.0.1:8081, reloads) and the Vite dev server (https://localhost:3001,
# proxies /api to it) together; Ctrl-C stops both. Installs missing dependencies first. Without a
# RACLOTTO_ADMIN_PASSWORD in the environment or .env, a new database gets user admin / admin.
#   ./dev.sh --demo   on a database of its own, filled anew with a demo evening (back/src/demo.py)
set -euo pipefail
cd "$(dirname "$0")"

web=()
case ${1:-} in
  "") ;;
  # Its passwords are public, and Vite, which phones on the network reach otherwise, passes the API on.
  --demo) web=(-- --host localhost) ;;
  *) echo "usage: ./dev.sh [--demo]" >&2; exit 2 ;;
esac

./setup.sh --quiet

if [ ${#web[@]} -gt 0 ]; then
  venv/bin/python -m back.src.demo
  export RACLOTTO_DATABASE_URL=sqlite:///demo.db RACLOTTO_LOG_FILE=demo.log
elif [ -z "${RACLOTTO_ADMIN_PASSWORD:-}" ] && ! grep -qE '^RACLOTTO_ADMIN_PASSWORD=.+' .env 2>/dev/null; then
  export RACLOTTO_ADMIN_PASSWORD=admin
  echo "Admin password for a new database: admin (an existing admin keeps theirs)"
fi

# Job control gives each server its own process group, so stopping it also stops the Flask
# reloader's child and Vite under npm.
set -m
pids=()
stop() {
  trap - EXIT INT TERM
  for pid in "${pids[@]}"; do kill -- "-$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap stop EXIT INT TERM

venv/bin/python -m back.src.dev > >(sed -u 's/^/[api] /') 2>&1 &
pids+=($!)
(cd front && exec npm start "${web[@]}") > >(sed -u 's/^/[web] /') 2>&1 &
pids+=($!)

echo "App: https://localhost:3001  (API: http://127.0.0.1:8081)"
# Either server exiting ends the session.
wait -n "${pids[@]}"
