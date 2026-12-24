#!/usr/bin/env bash
# PreToolUse on Edit and Write: refuses edits of generated files and says what regenerates them. No `deny` rule in
# settings.json, as a sandbox would hold that against the generators too.
source "$(dirname "$0")/edited-file.sh"
read_edited_file

# In any checkout: a session often edits a worktree of its own.
case $file in
  */back/openapi.json | */front/src/api/generated/*)
    echo "Generated from the endpoints and DTOs in back/src/. Change those, then run: cd front && npm run gen:api" >&2
    exit 2
    ;;
  */front/src/lib/api/__fixtures__/backendResponses.ts)
    echo "Recorded from the backend's real answers. Change back/test/export_wire_fixtures.py or the backend, then run: venv/bin/python -m back.test.export_wire_fixtures" >&2
    exit 2
    ;;
esac
exit 0
