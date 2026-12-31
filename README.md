# Raclotto

[![CI](https://github.com/mtunix/Raclotto/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/mtunix/Raclotto/actions/workflows/ci.yml)

Made for snack lovers by snack lovers <3

Raclotto is a raclette lottery. Everyone at the table joins a session and rolls pans of random
ingredients from the session's catalog, filtered by their diet, then rates what they got. Whoever
avoids an allergen gets only what someone at the table has checked for allergens; the app knows no
more than what the table entered. Rolling
earns XP and levels, rolling and rating earn achievements, and session events such as a pan swap
keep the table moving. Beside the rolls the table can play bingo with its ingredients, on the phone or on paper. When whoever manages the session ends it, everyone gets a recap of the evening;
the rules are in the app under Rules. Guests join a session by its link or QR code with just a name and can keep the account later;
full accounts are created by invite link. Ingredient catalogs can
be exported and imported, and profile pictures can be generated with Google's image model.

A Flask and SQLite backend serves a React and TypeScript frontend; both ship as one Docker image.

## Developing

You need Python 3.14 and Node 24.

```bash
./setup.sh                          # installs into venv/ and front/node_modules, then exits
venv/bin/python -m back.src.dev     # API on 127.0.0.1:8081, reloads on change
cd front && npm start               # frontend dev server, proxies the API to it
```

`./dev.sh` does all of this in one terminal: it installs what is missing, runs both servers until
Ctrl-C and serves the app at https://localhost:3001. `./setup.sh` does nothing when everything is
current, and installs again when the requirements, the lockfile or the Python or Node version
changed. The browser for the end-to-end tests is a big download, so only `./setup.sh --browser`
gets it.

`./dev.sh --demo` runs both servers on a database of its own, `instance/demo.db`, filled anew with a
demo evening each time: two linked tables, last week's session with its recap, pans, ratings and
photos. Sign in as Anna or admin with the password `raclotto-demo`. Everyone knows that one, so the
demo answers only on this machine. Your own database is never touched.

`.env.example` lists every variable; copy it to `.env` to set any. Set `RACLOTTO_ADMIN_PASSWORD`
there to get an `admin` user on the first start, who can then invite others. A session can be
renamed, closed and reopened only by its creator, an admin or members they let manage it too under
Settings → Session, and deleted only by its creator or an admin. Only admins change the
global settings. An admin grants or revokes admin for other users under Settings → Admins; nobody
changes their own, so there is always an admin left.

`./check.sh` runs the checks CI runs that your changes since `origin/dev` can break, side by side,
and ends with one verdict; `./check.sh --all` runs all of them. It prints the output of a check only
if it fails, uses half the cores (`--workers N` for another number), and changes none of your files.
The single commands behind it:

```bash
venv/bin/python -m unittest discover -s back/test -t .      # backend tests
venv/bin/mypy                                               # backend types
venv/bin/ruff check && venv/bin/ruff format --check         # backend lint and formatting
cd front && npx tsc -b && npm run lint && npx vitest run   # frontend types, lint and tests
cd front && npm run gen:api:check                           # the API client matches the backend
cd front && npm run test:e2e                                # end to end (./setup.sh --browser first)
```

The frontend's API client is generated from the backend: after changing a DTO, run
`cd front && npm run gen:api` to rewrite `back/openapi.json` and `front/src/api/generated/`.
To keep formatting-only commits out of `git blame`, run
`git config blame.ignoreRevsFile .git-blame-ignore-revs` once.

| Path | What's there |
|---|---|
| `back/src/` | Flask API: routes in `api/`, domain logic in `interactor/`, models in `entity/` |
| `back/migrations/` | Alembic revisions, applied when the app starts |
| `back/test/` | Unit and integration tests |
| `front/src/` | React app: views in `features/` and `shared/`, the generated client in `api/generated/` |
| `deploy/` | Caddy config, systemd unit, release and update scripts |

## Deploying with Docker

What you need: a server with Docker and Docker Compose, and a domain pointing at it.
[Caddy](https://caddyserver.com) answers on ports 80 and 443 and gets the HTTPS certificate on its own.

```bash
git clone https://github.com/mtunix/Raclotto raclotto && cd raclotto
cp .env.example .env    # set RACLOTTO_DOMAIN and RACLOTTO_JWT_SECRET, and RACLOTTO_ADMIN_PASSWORD for the first start
docker compose up -d
```

CI publishes the image of every [release](#releasing) as `ghcr.io/mtunix/raclotto:<version>`
and `:latest`. The server only needs `compose.yaml`, `deploy/Caddyfile` and `.env` from the
checkout. GitHub creates the package as private on the first release: make it public in the
package settings, or run `docker login ghcr.io` on the server with a token that has `read:packages`.

- **Update:** `docker compose pull && docker compose up -d`. The app migrates its database when it
  starts, and [copies it first](#undoing-a-migration). After the update that brings the allergen
  check, no ingredient counts as checked: whoever avoids an allergen can't roll until they have gone
  through them under "Ingredients". Everyone else rolls as before. Nuts, egg and shellfish are new, and
  every existing user starts as tolerating them: whoever avoids one has to enter it in their settings after
  the update, or they keep getting it. The app tells each of them once, inside a session.
- **Pin or roll back:** set `RACLOTTO_IMAGE=ghcr.io/mtunix/raclotto:2026.01` in `.env`, then
  `docker compose up -d`. An older release refuses a database that a newer one migrated:
  [undo the migration](#undoing-a-migration) first. A release without the allergen check deals
  unchecked ingredients to everyone again.
- **Which version runs:** `curl https://<domain>/api/health`.
- **Build on the server instead:** `docker compose up -d --build` (reports version `dev`).
- **Logs:** `docker compose logs -f app`; the app log is also in the volume (`raclotto-api.log`).
  It names [what is slow](#finding-what-is-slow).

All data (the database, generated images and photos of pans included, and the app log) lives in the `data` volume at
`/app/instance`. The database is `raclotto.db` together with its `raclotto.db-wal` file, which can
hold the latest changes: copy it only with the backup command below, never the file alone.

- **Back up:** `docker compose exec -T app python -m back.src.backup - > raclotto-$(date +%F).db`
  takes a consistent copy while the app runs. Run it from cron and keep the copies off the server.
- **Restore, or bring an existing database:** with the app stopped (`docker compose stop app`),
  `docker compose run --rm -T app sh -c 'cd /app/instance && rm -f raclotto.db-wal raclotto.db-shm && cat > raclotto.db' < raclotto.db`,
  then `docker compose up -d`. A `-wal` file left from the old database would be applied to the restored one.

**Disk space:** nearly all of it is photos of pans, up to 200 KB each: an evening of 80 pans with a photo each takes
16 MB at most. The three copies made before migrations hold them too, and a backup needs room for one more while it runs,
so plan five times the size of the database. Run by a user who can't write the database's folder, the backup takes that
room in the temporary folder instead. A photo someone removes is gone from the app at once, but stays in the backups and
copies made before, and its bytes in the database file until others overwrite them.
The one start that [cleans old profile pictures](#metadata-in-profile-pictures) needs room for two more while it runs,
without Docker one of them in the temporary folder.

Already running a reverse proxy? Leave Caddy out: publish the app on the loopback interface in a
`compose.override.yaml`, start only the app with `docker compose up -d app`, and proxy to
`127.0.0.1:8081`. `RACLOTTO_DOMAIN` still has to be set.

```yaml
services:
  app:
    ports:
      - "127.0.0.1:8081:8081"
```

## Deploying without Docker

What you need: Python 3.14, Node 24, git and systemd on the server, plus a reverse proxy for HTTPS.
The checkout belongs to you, and the service runs as a `raclotto` user that can write only `instance/`.

```bash
sudo useradd --system --user-group --no-create-home --home-dir /nonexistent raclotto
sudo mkdir /opt/raclotto && sudo chown "$USER": /opt/raclotto
git clone https://github.com/mtunix/Raclotto /opt/raclotto && cd /opt/raclotto
cp .env.example .env && sudo chgrp raclotto .env && chmod 640 .env
# in .env: RACLOTTO_JWT_SECRET, RACLOTTO_TRUSTED_PROXY=127.0.0.1, RACLOTTO_ADMIN_PASSWORD for the first start
mkdir instance && sudo chown raclotto: instance
sudo cp deploy/raclotto.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable raclotto
deploy/update.sh
```

`deploy/update.sh` is also the update: it checks out the latest release (or the one given,
`deploy/update.sh 2026.01`), installs the requirements, builds the frontend into `static/`
(`npm run build:static`) and restarts the service, which migrates the database and
[copies it first](#undoing-a-migration). The app listens on `127.0.0.1:8081`. With Caddy as the
proxy, the site block is:

```
raclotto.example.com {
	encode zstd gzip
	reverse_proxy 127.0.0.1:8081
}
```

- **Logs:** `journalctl -u raclotto -f`, and `instance/raclotto-api.log`, which names
  [what is slow](#finding-what-is-slow).
- **Back up:** `sudo -u raclotto venv/bin/python -m back.src.backup - > ~/raclotto-$(date +%F).db`.
- **Restore:** `sudo systemctl stop raclotto && sudo rm -f instance/raclotto.db-wal instance/raclotto.db-shm && sudo install -o raclotto -g raclotto -m 600 raclotto-<date>.db instance/raclotto.db && sudo systemctl start raclotto`.
  Copy the database only with the backup command: recent changes can be in `instance/raclotto.db-wal`.

## Finding what is slow

A request that takes longer than 200 ms leaves a line in the app log: its method and route, status,
total time, the part of it spent waiting for the database's write lock, and its number of queries.
A GET takes no lock, so it never waits for it.

```
Slow request: POST /api/pans/generate 200 ms=412 waited_ms=230 queries=57
```

This lists the slowest routes first, by the average time they took themselves, without the waiting:

```bash
cat instance/raclotto-api.log* | awk -F'Slow request: ' 'NF>1{split($2,f,/[ =]/); k=f[1]" "f[2]; own=f[5]-f[7]; n[k]++; s[k]+=own; if(own>m[k])m[k]=own} END{for(k in n) printf "%6d ms avg %6d ms max %5d x  %s\n", s[k]/n[k], m[k], n[k], k}' | sort -rn
```

With Docker, start it with `docker compose exec -T app sh -c 'cat instance/raclotto-api.log*' | awk …`
instead. Two kinds of route are slow on purpose: generating pictures (`/generate-banana`,
`/generate-profile-picture`) waits for the image model, and signing in, registering, claiming a guest
account and changing a password hash the password. At 5 MB the app starts a new log file and keeps
the three before it (`raclotto-api.log.1` to `.3`).

## Metadata in profile pictures

The server takes the place, the time and the like out of every profile picture. Those uploaded before it
did so are cleaned at the first start after the update, which takes some seconds longer. **The copy of the
database from just before, in `instance/backups/`, and your own earlier backups still hold them as they were
uploaded:** delete those once you are sure you won't go back. The database file and its `-wal` file no longer
hold them, unless the log says `The database files may still hold pictures`; then the next start tries again.
If `database or disk is full` stands before it, make room first: that start rebuilds the database, which takes
twice its size.

A picture that can't be cleaned, such as a GIF or a damaged file, stays as it is. Each start says how many
there are, and for each the user's id and why:

```bash
docker compose logs app | grep "can't be cleaned"        # with Docker
journalctl -u raclotto | grep "can't be cleaned"         # without Docker
```

It stays in its user's picture history, and at its address, also after they set another one.

## Undoing a migration

When an update changes the database's schema, the app first copies the database to
`instance/backups/raclotto.<UTC time>.<old revision>.db`; if it can't, it doesn't start. The newest
three copies stay: move one out of the folder to keep it longer. They hold everything the database
does, password hashes, emails, photos removed since and pictures from before they were cleaned included.
They are on the same disk, so they don't replace
backups kept off the server.

**First check whether the update migrated the database at all.** Look before changing anything, since
Docker drops a container's log with the container:

```bash
docker compose logs app | grep 'the copy from before is'        # with Docker
journalctl -u raclotto | grep 'the copy from before is'         # without Docker
```

- **No line from this update:** the migration failed or never ran, and the database is as it was. Go
  back to the older release and restore nothing: the files in `backups/` are from earlier updates.
- **`Migrated the database; the copy from before is …/backups/<file>`:** the older release refuses the
  database now. Restore exactly this `<file>`, as below.
- **The log is gone:** start the older release. If it refuses with `Can't locate revision` or "a newer
  release migrated it", the database was migrated, and the newest file in `backups/` is the copy.

Restoring loses everything done since the update. The commands stop the app, save the current
database as `instance/undone-<time>.db`, and put the copy in its place only if that worked. Then
start only the older release: a newer one would migrate the copy again.

With Docker:

```bash
docker compose stop app
docker compose run --rm app sh -c 'python -m back.src.backup instance/undone-$(date +%s).db && cd instance && ls backups/<file> && rm -f raclotto.db-wal raclotto.db-shm && cp backups/<file> raclotto.db'
# in .env: RACLOTTO_IMAGE=ghcr.io/mtunix/raclotto:<older version>
docker compose up -d
```

Without Docker, in the checkout; `deploy/update.sh` starts the service again:

```bash
sudo systemctl stop raclotto
sudo -u raclotto sh -c 'venv/bin/python -m back.src.backup instance/undone-$(date +%s).db && cd instance && ls backups/<file> && rm -f raclotto.db-wal raclotto.db-shm && cp backups/<file> raclotto.db'
deploy/update.sh <older version>
```

Delete the `undone-` file once nobody needs it.

## Releasing

Development happens on `dev`; `master` holds only releases. A version is
`<year>.<release>[<patch>]`: `2026.01`, `2026.02`, … with the release number starting at 01 each
year, and a fix to the latest release gets a letter, `2026.02a`, `2026.02b`, …

```bash
deploy/release.sh                        # dev, once CI is green on it, as the next release
git push --atomic origin master dev 2026.03
```

For a fix to the latest release without what is new on `dev`, branch from `master`, commit the
fix there, and release it as a patch; the script merges the branch into `dev` as well:

```bash
git switch -c fix-rating master          # … commit the fix
deploy/release.sh --patch fix-rating
git push --atomic origin master dev 2026.03a
```

`deploy/release.sh --patch` without a branch releases `dev` as a patch. The script merges into
`master`, tags the version and prints the push; it pushes nothing itself. Pushing the tag makes
CI test it, publish the image and create the GitHub release.
