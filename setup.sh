#!/usr/bin/env bash
# Installs what a checkout needs to run and be checked, then exits: venv/ with requirements-dev.txt
# and front/node_modules. Does nothing when both match their inputs, so it can run at any time.
#   --browser  also the Chromium that Playwright's tests run in (a big download)
#   --quiet    prints nothing when nothing is due, and one line per install otherwise
#   --check    installs nothing; names what is due and exits 1
set -euo pipefail
cd "$(dirname "$0")"

quiet="" check="" browser=""
for arg in "$@"; do
  case $arg in
    --quiet) quiet=1 ;;
    --check) check=1 ;;
    --browser) browser=1 ;;
    *) sed -n '2,6s/^# \{0,1\}//p' "$0" >&2; exit 2 ;;
  esac
done

say() { [ -n "$quiet" ] || echo "$*"; }
fail() { echo "setup.sh: $*" >&2; exit 1; }

# What each install was made from, kept inside it, so deleting the install deletes the mark.
VENV_MARK=venv/.setup-inputs
NODE_MARK=front/node_modules/.setup-inputs
venv_inputs() { sha256sum .python-version requirements.txt requirements-dev.txt; }
node_inputs() { sha256sum front/.nvmrc front/package.json front/package-lock.json; }

venv_due() { [ ! -x venv/bin/python ] || [ "$(cat "$VENV_MARK" 2>/dev/null)" != "$(venv_inputs)" ]; }
node_due() { [ ! -d front/node_modules ] || [ "$(cat "$NODE_MARK" 2>/dev/null)" != "$(node_inputs)" ]; }

python_version() { "$1" -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null || true; }

find_python() {
  local wanted candidate
  wanted=$(<.python-version)
  for candidate in "python$wanted" python3 python; do
    if [ "$(python_version "$candidate")" = "$wanted" ]; then
      echo "$candidate"
      return
    fi
  done
  fail "Python $wanted (.python-version) is not installed, or not on the PATH."
}

require_node() {
  local wanted found
  wanted=$(<front/.nvmrc)
  found=$(node --version 2>/dev/null) || fail "Node $wanted (front/.nvmrc) is not installed, or not on the PATH; with nvm: nvm install $wanted"
  [[ $found == "v$wanted."* ]] || fail "Node $wanted (front/.nvmrc) is needed, but node is $found; with nvm: nvm install $wanted"
}

# Its output only when it fails.
run() {
  local output
  if [ -z "$quiet" ]; then "$@"; return; fi
  output=$("$@" 2>&1) || { echo "$output" >&2; return 1; }
}

# The installed packages that requirements-dev.txt asks for neither itself nor through another package.
strangers() {
  venv/bin/python -I - <<'END'
from importlib.metadata import distributions
from pathlib import Path

from pip._vendor.packaging.requirements import Requirement
from pip._vendor.packaging.utils import canonicalize_name


def listed(file):
    for line in Path(file).read_text().splitlines():
        line = line.partition(" #")[0].strip()
        if line.startswith("-r "):
            yield from listed(line[3:].strip())
        elif line and line[0] not in "#-":
            yield Requirement(line)


installed = {canonicalize_name(each.metadata["Name"]): each for each in distributions()}
due, seen = list(listed("requirements-dev.txt")), set()
while due:
    wanted = due.pop()
    name = canonicalize_name(wanted.name)
    for extra in {"", *wanted.extras}:
        if name in installed and (name, extra) not in seen:
            seen.add((name, extra))
            needs = map(Requirement, installed[name].requires or ())
            due += [need for need in needs if not need.marker or need.marker.evaluate({"extra": extra})]
print(*sorted(installed.keys() - {name for name, _ in seen} - {"pip"}))
END
}

install_venv() {
  local python inputs ours="" extra
  python=$(find_python)
  # Read before the install: a pull meanwhile must not count as installed.
  inputs=$(venv_inputs)
  echo "Installing the Python packages into venv/"
  # Emptied, not deleted: it still tells a venv this script made from one it found.
  if [ -e "$VENV_MARK" ]; then ours=1; : > "$VENV_MARK"; fi
  if [ "$(python_version venv/bin/python)" != "$(<.python-version)" ]; then
    # --clear empties whatever is there.
    if [ -e venv ] && [ ! -e venv/pyvenv.cfg ] && [ -n "$(ls -A venv)" ]; then
      fail "venv/ is not empty and no Python environment; move it away and run ./setup.sh"
    fi
    # Another Python's packages, or a Python that is gone, are no use to this one.
    run "$python" -m venv --clear venv
    ours=1
    : > "$VENV_MARK"
  elif ! venv/bin/python -m pip --version >/dev/null 2>&1; then
    run "$python" -m venv venv
  fi
  # Packages that are already right stay, so this also takes over a venv from before there were marks.
  run venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements-dev.txt
  # pip leaves what a requirement no longer brings, and CI's new venv doesn't have it.
  extra=$(strangers)
  if [ -n "$extra" ] && [ -n "$ours" ]; then
    echo "Uninstalling what the requirements no longer ask for: $extra"
    # shellcheck disable=SC2086  # one name per word
    run venv/bin/python -m pip uninstall --quiet --disable-pip-version-check --yes $extra
  elif [ -n "$extra" ]; then
    echo "venv/ was not made by this script and holds packages the requirements don't ask for: $extra"
    echo "They stay for now, though CI doesn't have them; the next change of the requirements uninstalls them."
  fi
  echo "$inputs" > "$VENV_MARK"
}

# npm writes this list last, so an unmarked node_modules that has it is whole; it says what is in it.
node_modules_match() {
  node -e '
    const read = (file) => JSON.parse(require("fs").readFileSync(file, "utf8")).packages;
    const [wanted, found] = [read("front/package-lock.json"), read("front/node_modules/.package-lock.json")];
    delete wanted[""];
    const same = Object.entries(wanted).every(([path, { version, optional }]) =>
      found[path] ? found[path].version === version : optional);
    process.exit(same && Object.keys(found).every((path) => wanted[path]) ? 0 : 1);
  ' 2>/dev/null
}

install_node_modules() {
  local inputs
  inputs=$(node_inputs)
  # An install from before there were marks: a dev server may be running on it, so it isn't replaced in vain.
  if [ ! -e "$NODE_MARK" ] && node_modules_match; then
    echo "$inputs" > "$NODE_MARK"
    say "front/node_modules matches package-lock.json"
    return
  fi
  echo "Installing the npm packages into front/node_modules"
  # Both, or a run interrupted while npm deletes would look whole.
  rm -f "$NODE_MARK" front/node_modules/.package-lock.json
  (cd front && run npm ci --no-audit --no-fund)
  echo "$inputs" > "$NODE_MARK"
}

# The directories Playwright would install into hold a marker file once the download is complete.
browser_due() {
  local locations dir
  locations=$(cd front && npx --no-install playwright install --dry-run --only-shell chromium 2>/dev/null |
    sed -n 's/^ *Install location: *//p')
  [ -n "$locations" ] || return 0
  while IFS= read -r dir; do
    [ -e "$dir/INSTALLATION_COMPLETE" ] || return 0
  done <<< "$locations"
  return 1
}

due=()
# A linked install belongs to another checkout: installing through the link would change it under that one.
notice_link() {
  [ -e "$1" ] || fail "$1 is a link to nothing; remove it and run ./setup.sh"
  echo "$1 is a link to another checkout's and may be out of date; run ./setup.sh there." >&2
}
if venv_due; then
  if [ -L venv ]; then notice_link venv; else due+=(venv); fi
fi
if node_due; then
  if [ -L front/node_modules ]; then notice_link front/node_modules; else due+=(front/node_modules); fi
fi

if [ -n "$check" ]; then
  [ ${#due[@]} -eq 0 ] || fail "not installed or out of date: ${due[*]}; run ./setup.sh"
  if [ -n "$browser" ] && browser_due; then fail "Playwright's Chromium is missing; run ./setup.sh --browser"; fi
  exit 0
fi

require_node
if [ ${#due[@]} -gt 0 ]; then
  # A second run waits here, then finds the work done. The lock is on the directory and leaves no file.
  exec 9< .
  if ! flock --nonblock 9; then
    echo "Waiting for another setup.sh"
    flock 9
  fi
  for part in "${due[@]}"; do
    case $part in
      venv) if venv_due; then install_venv; fi ;;
      front/node_modules) if node_due; then install_node_modules; fi ;;
    esac
  done
fi

if [ -n "$browser" ] && browser_due; then
  echo "Installing Playwright's Chromium"
  (cd front && run npx --no-install playwright install --only-shell chromium)
  # It needs system libraries a server may lack; installing those takes root.
  say "If it doesn't start: cd front && sudo npx playwright install-deps chromium"
fi
say "Ready."
