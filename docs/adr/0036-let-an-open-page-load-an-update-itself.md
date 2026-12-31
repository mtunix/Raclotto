# Let an open page load an update itself

- Status: accepted
- Date: 2026-12-31

## Context

An update replaces the frontend's files, whose names carry their content. A page opened before it still knows the old
names: the first page somebody turned to afterwards failed with "Seite nicht geladen", and everybody at the table had to
load the app anew by hand. Who did not turn to another page went on with the old one, without a word.

## Decision

- **The server names its build with every answer of the API** (`X-Raclotto-Build`, `back/src/driver/frontend_build.py`): the
  main script of its `index.html`, whose name changes with any of the app's code. The page compares it with the script it
  was started by (`lib/api/appBuild.ts`). The polls that run anyway bring the news, and an update of the server alone
  asks nobody to load anything. The release's version would, and a page doesn't know its own.
- **The next page somebody opens loads the new build,** at the address they went to: what was typed on the last page is
  given up by then. If the answer takes longer than two seconds, the page after it does. An open page is never taken away from under somebody; it says that there is a new version, with a button.
- **A page that failed loads it at once,** and asks for it while the server is down. So does a paired screen, where nobody
  may stand near to tap.
- **Only while the server answers:** it is asked right before, or the browser's own error page would take the app's place.
- **It waits** for a change that has no answer yet, for XP being told, and on a paired screen for the end of fullscreen,
  which a page can't enter by itself.
- **Once for each build and tab** (`sessionStorage`): should a cache give out the old page again, it isn't loaded for ever.

## Consequences

- Pages from before this decision don't know the header; their first update still needs a reload by hand.
- A signed-in user's dashboard in fullscreen goes on with the old build until somebody leaves it and turns to another page.
- A change of `index.html` alone goes unnoticed, as no script's name changes with it.
