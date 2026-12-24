# Sourced by the hooks on Edit and Write: sets `file` to the path in the hook's JSON, empty if there is none.
# Python 3 or Node reads it, as jq may be missing. The closing slash keeps newlines at the end of a name.
read_edited_file() {
  local input
  input=$(cat)
  file=$(python3 -I -c '
import json, os, sys
path = json.load(sys.stdin)["tool_input"]["file_path"]
sys.stdout.buffer.write(os.fsencode(os.path.realpath(path)) + b"/")
' <<< "$input" 2>/dev/null) || file=$(node -e '
const path = JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input.file_path;
process.stdout.write(require("path").resolve(path) + "/");
' <<< "$input" 2>/dev/null) || file=
  file=${file%/}
}
