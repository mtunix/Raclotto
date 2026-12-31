# Frontend

React 19 and TypeScript, Zustand and SWR, antd, Vite 8. The rules first, then a map; the comments at the top
of a module say the rest. Paths here are below `front/src/`, or start at `front/`; run commands in `front/`.

## Talking to the backend

- **Call the generated functions and hooks** (`api/generated/`), and use the generated types as they are, without
  casts. They go through `transport()` (`lib/api/transport.ts`), which adds the token and handles a 401. Never
  import axios elsewhere.
- **Report what happened, never which keys to refetch:** `report({ type: "panRated", … })` (`lib/api/changes.ts`)
  refetches what the change alters and tells the lists that keep pages of their own (`onChange`).
- **A change from a view runs through `useChange`** (`lib/api/useChange.ts`): it sends, toasts, logs and keeps
  `pending`. Views never write their own `.catch` toast.
- **A roll's outcome is applied, not refetched:** roll through `useRollSession`
  (`features/generation/rollSession.ts`), never by fetching the user again and comparing XP.
- **What must not happen twice goes through `askOnce`** (`lib/api/askOnce.ts`, ADR 0021, 0028): rolls and joins, whose
  answer may get lost. What has none yet outlives a reload in `lib/api/unanswered.ts`, for the user who asked.
- **The signed-in user lives only in `AuthSlice.ts`;** nothing caches `/auth/me`. **The current session is the one the
  URL names:** read it with `useCurrentSession()`, change its life through `sessionLifecycle`
  (`shared/currentSession.tsx`).
- **Time that runs out is measured by the server's clock** (`lib/api/serverClock.ts`): polled answers are often a 304,
  so they can't say that something is over.

## Text and language

- Every text the user sees is a key in both `locales/de/translation.json` and `locales/en/translation.json`, without a
  fallback in code. Dates go through `formatDate` / `formatDateTime`, numbers through `formatNumber` / `formatRating`
  (antd's `Statistic`: `numberFormatter`), all in `lib/language.ts`.
- What the backend names by an identifier is translated here: achievements by `key` (`shared/achievementText.ts`),
  events by `event_type` and `data` (`shared/EventDisplay/eventKinds.tsx`, one entry for each type), errors by `code`
  (`failureMessage`, `lib/api/failedRequest.ts`).
- `locales/translations.test.ts` checks the keys, the texts of identifiers and that none promises an ingredient is
  safe; not the formatting.

## Code

- `shared/` never imports `features/`.
- The page loads and calls nothing but its own server, and runs no inline script (`back/src/driver/security_headers.py`).
  `npm start` doesn't send that policy; only the end-to-end tests notice a violation.
- Domain rules live in modules without a view: `model/`, and beside their feature. Those the backend enforces too
  (`model/permissions.ts`, `model/diet.ts`) only hide what it would refuse; what an ingredient is to somebody the
  backend says.
- **`model/diet.ts` has the one list of allergens and categories.** Never write a second one.
- Strict TypeScript, no `any`: `unknown` and guards.
- **The React Compiler skips** a component or hook with `try/finally`, or with a conditional, `&&`, `||` or `?.` inside
  `try/catch`. Write a request as a promise chain. Memoize by hand only where identity matters: an effect's
  dependency, a value compared by identity.
- Name inputs take `maxLength={MAX_NAME_LENGTH}` (`model/limits.ts`).
- TypeScript stays on 6, since version 7's compiler has no JS API yet, which `typescript-eslint` needs. Babel stays
  on 7: with 8 the React Compiler silently skips components.

## Styles

- **Restyle antd** through the theme first (tokens and component tokens, `AppTheme.tsx`), then a class through
  `className` or `classNames`, and only what neither reaches in `antd.css`. antd sits in a cascade layer, so
  the app's CSS wins by its own class alone.
- Colours, font sizes and radii come from antd's `--ant-*` or the app's `--rc-*` (`tokens.css`, the only CSS with
  colour literals; `palette.ts` feeds the theme). No `!important`.

## Tests

- `./test.sh front/src/<path>` from the root is the edit loop, for a file or a folder; then
  `npx tsc -b`, `npm run lint`, and `npm run lint:css` after CSS changes. Lint takes no warnings. An exception is one
  line with its reason: `eslint-disable-next-line <rule> -- <why>`, in CSS
  `/* stylelint-disable-next-line <rule> -- <why> */`.
- **The extension decides where a test runs:** `*.test.ts` in Node without a DOM (project `logic`), `*.test.tsx` in
  jsdom (project `dom`). One that needs `document`, `window`, `localStorage` or `renderHook` is a `*.test.tsx`, even
  without JSX.
- **Trap:** in a `*.test.ts`, code guarded by `typeof window === "undefined"` takes the branch without a browser
  instead of failing.
- `setupTests.ts` applies to every test (translations, `FakeTransport`, the guard on `console.error`), `setupDom.ts` to
  `dom` only. Each file gets a fresh context in a worker that lives on: nothing carries over between files.
- A test or hook has 15 s, `findBy…` and `waitFor` have 5 s.
- Globals as in Jest, `vi.*` for mocks. Call the generated functions against `FakeTransport` (`setTransport(fake)`,
  `fake.on(...)`, `fake.last(...)`) with fixtures from `lib/api/__fixtures__/backendResponses.ts`; don't mock axios or
  modules.
- Every test starts with an empty `FakeTransport` and fails on a `console.error` it didn't silence
  (`vi.spyOn(console, 'error').mockImplementation(() => {})`).
- Views render through `renderRoutes` / `renderRoute` (`testUtils.tsx`); set the Zustand stores with `setState`.
- `front/.vitest/` holds antd bundled for the tests: generated, ignored by git, safe to delete.

## End-to-end tests

`npm run test:e2e` runs Playwright against the production server and build, on a throwaway database.

- **Use Playwright's own Chromium** (`./setup.sh --browser`), as CI and `./check.sh` do. The installed Chrome
  (`E2E_CHANNEL=chrome`) passes tests that fail on CI.
- `front/e2e/support.ts` has `t(key)` for texts (the app runs in German), `createSession` and
  `addIngredients(page, session, PANTRY)`. Each test makes its own session. One fails on any page or console
  error it didn't allow (`test.use({ allowedConsoleErrors })`).
- **Screenshots** (`front/e2e/screenshots.spec.ts`) compare the key screens with baselines from CI's Chromium. After a
  deliberate change to the look, have CI make new ones: `docs/operations.md`. To check a refactor, set
  `E2E_SCREENSHOT_DIR` to a folder, run with `--update-snapshots` before the change and without after it.

## Map

| Path | What it holds |
|---|---|
| `main.ts`, `index.tsx`, `App.tsx`, `Router.tsx` | Start, frame and routes |
| `lib/api/` | The seam to the backend, reported changes, SWR's retries, failures, the server's clock |
| `lib/language.ts`, `i18n.ts`, `AntdLocale.tsx` | The language shown, and everything formatted in it |
| `model/` | Diet and allergens, traits, when names are the same, permissions, levels, card frames, limits |
| `features/generation/` | Classic, bandit and hand-picked rolls, rounds, the pan a round served |
| `features/generation/stage/`, `features/generation/bandit/` | The scenes that cover a roll and who chooses them (ADR 0023); the slot machine |
| `shared/ingredientArt/` | An ingredient's picture by its name, never against its flags; the painter of cut paper |
| `features/bingo/`, `shared/bingo/` | The card, its list and print; the game, held back while a pan is played |
| `features/history/`, `features/rating/` | Lists of pans, their photos, deleting and rating them |
| `features/ingredients/` | The catalog, the starter list and adding several, allergen review, preparation types |
| `features/dashboard/`, `features/recap/` | The big screen; the recap and its image |
| `features/recap/story/` | Somebody's own recap: the chapters, the story of paper cards, the text, their image |
| `features/display/` | `/tv`: a screen that asks with its own token, whoever is signed in, and shows the dashboard (ADR 0026) |
| `features/settings/` | Import, event configs, parties, paired screens, admins |
| `features/auth/`, `features/profile/`, `features/achievements/` | Signing in and joining, a profile, the list of achievements |
| `shared/update/` | Loading the app anew after an update (ADR 0036) |
| `shared/` | Pan card, notices of events, XP notification, the New Year countdown, the current session, profile pictures |
| `AuthSlice.ts`, `AppSlice.ts`, `tokenRefresh.ts` | The stores, and keeping the user signed in |
