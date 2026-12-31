# Operations

CI, releases, deployment and dependency updates. The steps for an operator are in `README.md`; this
says how the pieces fit, for whoever changes them.

## CI

`.github/workflows/ci.yml` runs on pushes to `dev`, release tags, pull requests and by hand. A push to
`master` alone runs nothing; its release tag does.

- **The checks** are those of `./check.sh --all`: ruff, the backend suite with coverage, mypy, tsc, ESLint,
  Stylelint, Vitest with coverage, the production build, `npm run gen:api:check` and Playwright. A step you
  add to CI needs its line in `check.sh`; `back/test/unit/test_check_script.py` compares the two.
- **Versions** of Python and Node come from `.python-version` and `front/.nvmrc`. Actions are pinned to
  commit SHAs, base images by tag and digest; bump both parts together.
- **The `image` job** runs after the checks pass, for a release tag or a manual run only. It builds the
  Docker image and smoke-tests it: healthy, serves the index, `/api/health` reports the version. For a tag it
  first checks that this is a version on `master`, then pushes `ghcr.io/mtunix/raclotto:<version>` and
  `:latest`, and creates the GitHub release.
- **After changing `Dockerfile`, `.dockerignore` or `requirements.txt`** build an image by hand:
  `gh workflow run ci.yml --ref dev`. No check on a push builds it.
- **New screenshot baselines:** `gh workflow run ci.yml --ref <branch> -f update_screenshots=true` commits
  them to that branch and runs nothing else; that commit starts no CI run of its own.

Coverage has to reach `fail_under` in `pyproject.toml` and `coverage.thresholds` in `front/vite.config.ts`.

## Releases

A release is a tag `<year>.<release>[<patch>]` on `master`: `2026.01`, `2026.02`, a fix to it `2026.02a`; the
number restarts at 01 each year. `deploy/release.sh` makes it from `dev`, `deploy/release.sh --patch [BRANCH]`
a letter. Never by hand. `back/src/version.py` holds the numbering and reads the running app's version
from the `VERSION` file its build wrote (the Docker build argument, or `git describe` in
`deploy/update.sh`). Without the file it is `dev`. `/api/health` reports it.

## Deployment

Two routes; keep both working.

- **Docker, the main one.** `Dockerfile` builds the frontend in a Node stage and copies it into `static/` of a
  Python image that runs `back.src.main`, with a healthcheck on `GET /api/health`. `compose.yaml` runs it
  behind Caddy (`deploy/Caddyfile`), with the `data` volume at `/app/instance`. The app's container may write only
  that volume and an in-memory `/tmp` of 256 MB, without any capability, as strict as the systemd unit.
  `.dockerignore` is an allowlist: a new top-level path the app needs at runtime has to be added there.
- **systemd.** `deploy/raclotto.service` runs `back.src.main` from a checkout. `deploy/update.sh` checks out the
  release, installs, builds the frontend into `static/` (`npm run build:static`) and restarts.

On either route the app sends its own security headers (`back/src/driver/security_headers.py`); the proxy adds none.

`static/` is build output and ignored by git. Never commit a frontend build.

`.env.example` documents every variable. `RACLOTTO_DOMAIN` and `RACLOTTO_IMAGE` are read only by
`compose.yaml`. Production refuses to start without its own `RACLOTTO_JWT_SECRET`.

## Dependency updates

Dependabot (`.github/dependabot.yml`) opens weekly pull requests against `dev` for actions, base images
(patch and digest only), pip and npm. The major lines of Node, Python and TypeScript, and Babel's, move by
hand; the reasons are beside the rules there.
