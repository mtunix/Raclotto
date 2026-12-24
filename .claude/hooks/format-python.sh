#!/usr/bin/env bash
# PostToolUse on Edit and Write: formats the Python file just edited. Only `ruff format`: `ruff check --fix` would
# remove an import whose use comes with the next edit. Never blocks: a file that doesn't parse yet stays as it is.
source "$(dirname "$0")/edited-file.sh"
root=$(cd "$(dirname "$0")/../.." && pwd -P)
read_edited_file

case $file in
  "$root"/*.py)
    # --force-exclude: a file named outright is formatted even in venv/ otherwise.
    "$root/venv/bin/ruff" format --quiet --force-exclude -- "$file" >/dev/null 2>&1
    ;;
esac
exit 0
