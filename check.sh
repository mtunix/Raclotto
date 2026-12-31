#!/usr/bin/env bash
# Runs the checks CI runs and ends with one verdict; exits 0 only if everything it ran passed.
#   ./check.sh                what the changes since origin/dev can break, uncommitted ones included
#   ./check.sh --all          everything
#   ./check.sh --workers N    N processes at most (default: half the cores; or set CHECK_WORKERS)
# It leaves the checkout as it was: what writes files (the generated client, the end-to-end build) runs in a copy.
set -euo pipefail
cd "$(dirname "$0")"

# Above each check: the CI steps it stands for, word for word. back/test/unit/test_check_script.py compares them with
# .github/workflows/ci.yml, so a step CI gains has to be added here.

# CI: venv/bin/ruff check --output-format github
check_ruff() { venv/bin/ruff check; }

# CI: venv/bin/ruff format --check
check_format() { venv/bin/ruff format --check; }

# CI: venv/bin/coverage run -m unittest discover -s back/test -t .
# CI: venv/bin/coverage report --format=markdown | tee -a "$GITHUB_STEP_SUMMARY"
check_backend() { venv/bin/python -m back.test.parallel --workers "$1"; }

# A part of the backend suite, for changes that need no more of it.
check_guides() { venv/bin/python -m unittest back.test.unit.test_guides; }

# CI: venv/bin/mypy
check_mypy() { venv/bin/mypy; }

# CI: npx tsc -b
check_tsc() { cd front && npx tsc -b; }

# CI: npm run lint
check_eslint() { cd front && npm run lint; }

# CI: npm run lint:css
check_stylelint() { cd front && npm run lint:css; }

# CI: npm run test:coverage -- --coverage.reporter=text-summary --coverage.reporter=json-summary
check_vitest() {
  cd front && npm run test:coverage -- --maxWorkers="$1" \
    --coverage.reporter=text-summary --coverage.reportsDirectory="$run/coverage"
}

# CI: npm run build
check_build() { cd front && npm run build -- --outDir "$run/build" --emptyOutDir; }

# In a copy: it regenerates the client in place, under the feet of every frontend check. There it compares with the
# files as they are now, committed or not.
# CI: npm run gen:api:check
check_contract() {
  copy_checkout "$run/contract"
  cd "$run/contract"
  git init --quiet
  git add --all
  git -c user.name=check -c user.email=check@localhost -c commit.gpgSign=false -c core.hooksPath=/dev/null \
    commit --quiet --message "The checkout as it is"
  cd front
  if ! npm run gen:api:check; then
    echo "The generated client is out of date: cd front && npm run gen:api (this check touched only its copy)."
    return 1
  fi
}

# In a copy: it builds into static/, which a server run from this checkout may be serving.
# The screenshots are compared too: in Playwright's Chromium, with the app's own fonts, they come out as on CI.
# CI: mkdir -p "$E2E_RUN_DIR" && npm run test:e2e
check_e2e() {
  ./setup.sh --check --browser --quiet
  copy_checkout "$run/e2e"
  mkdir "$run/e2e-run"
  cd "$run/e2e/front"
  # E2E_CHANNEL would swap CI's Chromium for the installed Chrome, which passes tests that fail there.
  # Three times the usual time for a test: a busy machine is no failure.
  env -u E2E_CHANNEL E2E_RUN_DIR="$run/e2e-run" E2E_PORT="$(free_port)" \
    npm run test:e2e -- --workers="$1" --timeout=90000
}

# In the order they start. e2e comes last and alone: its browser tests time out beside other work.
CHECKS=(guides ruff format eslint mypy tsc stylelint contract build backend vitest e2e)

root=$PWD
export CI=true NO_COLOR=1
# A git hook sets these for its own checkout; the copies have their own.
# shellcheck disable=SC2046  # one name per word
unset $(git rev-parse --local-env-vars)

copy_checkout() {
  mkdir "$1"
  # Without deleted files and, by their trailing slash, other repositories inside this one.
  git ls-files -z --cached --others --exclude-standard | while IFS= read -r -d '' file; do
    if [[ $file != */ ]] && { [ -e "$file" ] || [ -L "$file" ]; }; then printf '%s\0' "$file"; fi
  done | tar --create --null --files-from=- | tar --extract --directory "$1"
  ln -sfn "$root/venv" "$1/venv"
  ln -sfn "$root/front/node_modules" "$1/front/node_modules"
}

free_port() {
  "$root/venv/bin/python" -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'
}

# What a changed file can break; a file nobody thought of: everything.
checks_for() {
  local backend="ruff format mypy backend" frontend="tsc eslint vitest build"
  case $1 in
    # ruff leaves out what it ignores.
    .gitignore) echo "ruff format" ;;
    # test_guides.py reads the agents' guides, and what they name.
    *.md | docs/* | .claude/*) echo guides ;;
    # Read by people only, or by nothing CI's test jobs run.
    LICENSE | .git-blame-ignore-revs | .vscode/*) ;;
    Dockerfile | .dockerignore | compose.yaml | deploy/* | .env.example | .github/dependabot.yml) ;;
    setup.sh | dev.sh | front/scripts/*.sh) ;;
    # test_check_script.py and test_test_script.py read them.
    .github/* | check.sh | test.sh) echo "$backend" ;;
    # The frontend's import tests read these too.
    back/test/fixtures/*) echo "$backend vitest" ;;
    # What the end-to-end tests run against.
    back/test/e2e_server.py) echo "$backend e2e" ;;
    back/test/* | back/migrations/* | alembic.ini | requirements-dev.txt) echo "$backend" ;;
    back/*) echo "$backend contract" ;;
    # orval reads how the mutator is called.
    front/src/api/generated/* | front/src/lib/api/orvalMutator.ts) echo "$frontend contract" ;;
    front/src/*.css) echo "$frontend stylelint" ;;
    front/src/*) echo "$frontend" ;;
    front/e2e/*) echo "tsc eslint e2e" ;;
    # The guides name its scripts.
    front/package.json) echo "$frontend stylelint contract e2e guides" ;;
    front/*) echo "$frontend stylelint contract e2e" ;;
    *) echo "${CHECKS[*]}" ;;
  esac
}

# Null-separated: changed, deleted and new files, committed since the merge base or not.
changed_files() {
  { git diff --name-only --no-renames -z "$1" && git ls-files -z --others --exclude-standard; } | sort -zu
}

cores=$(nproc)
workers=${CHECK_WORKERS:-$((cores > 1 ? cores / 2 : 1))} everything=""
while [ $# -gt 0 ]; do
  case $1 in
    --all) everything=1 ;;
    --workers) workers=${2:-}; shift ;;
    *) sed -n '2,6s/^# \{0,1\}//p' "$0" >&2; exit 2 ;;
  esac
  shift || break
done
[[ $workers =~ ^[1-9][0-9]*$ ]] || { echo "check.sh: --workers takes a number from 1" >&2; exit 2; }

# Linked installs may lag behind; that is said, not refused.
./setup.sh --check --quiet || exit 1

run=$(mktemp -d "${TMPDIR:-/tmp}/raclotto-check.XXXXXX")
declare -A name_of=()
keep_logs=""

# On every way out, so that no check runs on and no copy stays: also when the output is cut off (`| head`).
clean_up() {
  local code=$? pid
  trap '' INT TERM HUP PIPE
  if [ ${#name_of[@]} -gt 0 ]; then
    # Playwright stops its server and browsers on INT, but not on TERM.
    for pid in "${!name_of[@]}"; do kill -INT -- "-$pid" 2>/dev/null || true; done
    for _ in {1..50}; do
      for pid in "${!name_of[@]}"; do
        if kill -0 -- "-$pid" 2>/dev/null; then sleep 0.1; continue 2; fi
      done
      break
    done
    for pid in "${!name_of[@]}"; do kill -KILL -- "-$pid" 2>/dev/null || true; done
  fi
  [ -n "$keep_logs" ] || rm -rf "$run"
  if [ "$code" -eq 130 ]; then echo "INTERRUPTED: no verdict" || true; fi
}
trap clean_up EXIT
trap 'exit 130' INT TERM HUP
trap 'exit 141' PIPE

declare -A chosen=()
uncovered=()
if [ -z "$everything" ]; then
  against=origin/dev
  git rev-parse --quiet --verify "$against" >/dev/null || against=dev
  if base=$(git merge-base HEAD "$against" 2>/dev/null); then
    changed_files "$base" > "$run/changed" || {
      echo "FAILED: git couldn't list what changed, so nothing was checked. --all doesn't ask it."
      exit 1
    }
    count=0
    while IFS= read -r -d '' file; do
      # Links git worktrees share their installs through.
      case $file in venv | front/node_modules) continue ;; esac
      count=$((count + 1))
      names=$(checks_for "$file")
      [ -n "$names" ] || uncovered+=("$file")
      for name in $names; do chosen[$name]=1; done
      # A guide may still name it.
      [ -e "$file" ] || chosen[guides]=1
    done < "$run/changed"
    echo "Changed since $against ($(git rev-parse --short "$base")), uncommitted files included: $count; workers: $workers"
  else
    echo "No commit in common with origin/dev or dev, so everything runs; workers: $workers"
    everything=1
  fi
fi
if [ -n "$everything" ]; then for name in "${CHECKS[@]}"; do chosen[$name]=1; done; fi

waiting=() left_out=()
for name in "${CHECKS[@]}"; do
  if [ "$name" = guides ] && [ -n "${chosen[backend]:-}" ]; then continue; fi
  if [ -n "${chosen[$name]:-}" ]; then waiting+=("$name"); else left_out+=("$name"); fi
done

declare -A started=() width=()
used=0 passed=() failed=()

# How many of the workers a check takes: the test suites all of them, so they run one after the other.
for name in "${CHECKS[@]}"; do width[$name]=1; done
width[backend]=$workers width[vitest]=$workers width[e2e]=$workers

# Whether a check may start beside those that run now.
fits() {
  local running=" ${name_of[*]} "
  [ $((used + width[$1])) -le "$workers" ] || return 1
  case $1 in
    # Both run `tsc -b`, which keeps its state in one file.
    build) [[ $running != *" tsc "* ]] ;;
    e2e) [ ${#name_of[@]} -eq 0 ] ;;
  esac
}

start_what_fits() {
  local name later=()
  for name in "${waiting[@]}"; do
    if fits "$name"; then
      # Job control gives each check its own process group, so stopping it stops what it started.
      set -m
      (trap - INT TERM HUP PIPE; set -e; "check_$name" "${width[$name]}") </dev/null >"$run/$name.log" 2>&1 &
      set +m
      name_of[$!]=$name started[$name]=$SECONDS used=$((used + width[$name]))
    else
      later+=("$name")
    fi
  done
  waiting=("${later[@]}")
}

detail() {
  case $1 in
    backend) sed -n 's/^Ran \([0-9]*\) of .*/  \1 tests/p' "$run/backend.log" ;;
    vitest) sed -n 's/^ *Tests  *\(.*\) ([0-9]*)$/  \1/p' "$run/vitest.log" ;;
    # CI retries a failed browser test once, and so does this; what passed only then is worth knowing.
    e2e) sed -nE 's/^ *([0-9]+ (passed|flaky|skipped)).*/  \1/p' "$run/e2e.log" | tr -d '\n'; echo ;;
  esac
}

show_log() {
  local lines
  lines=$(wc -l < "$1")
  if [ "$lines" -le 100 ]; then
    sed 's/^/    /' "$1"
  else
    head -n 20 "$1" | sed 's/^/    /'
    echo "    ... $((lines - 100)) lines left out, all of it in $1"
    tail -n 80 "$1" | sed 's/^/    /'
  fi
}

while [ $((${#waiting[@]} + ${#name_of[@]})) -gt 0 ]; do
  start_what_fits
  code=0
  wait -n -p finished "${!name_of[@]}" || code=$?
  name=${name_of[$finished]}
  unset "name_of[$finished]"
  used=$((used - width[$name]))
  if [ $code -eq 0 ]; then
    passed+=("$name")
    printf 'ok      %-10s %4ss%s\n' "$name" $((SECONDS - started[$name])) "$(detail "$name")"
  else
    failed+=("$name")
    printf 'FAILED  %-10s %4ss%s\n' "$name" $((SECONDS - started[$name])) "$(detail "$name")"
    show_log "$run/$name.log"
  fi
done

list() { local joined; printf -v joined '%s, ' "$@"; echo "${joined%, }"; }

word=PASSED notes=""
if [ ${#uncovered[@]} -gt 0 ]; then
  echo "No check covers: $(list "${uncovered[@]}")"
  case " ${uncovered[*]} " in
    *" Dockerfile "* | *" .dockerignore "*) echo "The image is built and tested by: gh workflow run ci.yml --ref <branch>" ;;
  esac
fi
if [ ${#left_out[@]} -gt 0 ]; then
  word="PASSED, BUT ONLY PARTLY CHECKED"
  notes=" NOT RUN, as these changes rarely break them (--all runs them): $(list "${left_out[@]}")."
fi
if [ ${#failed[@]} -gt 0 ]; then
  rm -rf "$run/contract" "$run/e2e" "$run/build" "$run/coverage"
  echo "FAILED: $(list "${failed[@]}").${passed:+ Passed: $(list "${passed[@]}").}$notes Logs: $run"
  # Only now has anybody read where they are.
  keep_logs=1
  exit 1
fi
if [ ${#passed[@]} -eq 0 ]; then
  echo "NOTHING CHECKED: no check covers what changed. --all runs everything."
else
  echo "$word: $(list "${passed[@]}").$notes"
fi
