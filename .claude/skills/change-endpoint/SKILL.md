---
name: change-endpoint
description: Steps for adding or changing an endpoint of Raclotto's API, from the route and its DTOs to the generated client and the wire fixtures. Use when a task adds a route, changes a request or response field, or adds an error code.
---

# Add or change an endpoint

Example in the history: `56b1ec3` "Add photos to pans" (a PUT and a DELETE below `/pans`, a module, a new field in
`PanDto`). For a field alone, start at step 2 and leave out what it doesn't touch.

1. **Behaviour** goes into a module in `back/src/interactor/`, tested there. It raises its own errors, flushes and
   never commits.
2. **DTOs** in `back/src/dto/`: bodies and queries are a `RequestDto`, answers a `ResponseDto`. Reuse the resource's
   canonical one. A name a user gives is `Name`, in requests only, so that longer ones stored earlier still answer;
   colours are `Color`, uploaded pictures `UploadedPicture` (`back/src/dto/user.py`).
3. **Route** in `back/src/api/<resource>_api.py`; a new class also goes into `APIS` in `back/src/api/registry.py`.
   `BaseApi.endpoint(route, methods, ...)` takes:
   - `query=`, `body=`: the handler gets them validated, path parameters as plain arguments.
   - `response=XDto`, `response=list[XDto]` or `status=204`: the handler returns exactly that. Pages are `*PageDto`.
   - `operation_id=`: the name of the client's function (`rollPan`), unique across the app.
   - `raises=`: each module error the handler lets through, with its `ErrorSpec`; one with a nested `Kind` enum, kind
     by kind. One left out is a logged 500.
   - `errors=`: the statuses raised as `ApiError` on the way: 404 by `found`, 403 by `guarded()`, 409 for a closed
     session. 400 and 401 are implied; 406, 413 and 415 come from the machinery and stay out of the spec.
   - `revalidated=True`: for a polled GET whose answer depends on nothing but the address, the database, the
     signed-in user and the date (ADR 0013).
4. **Who may:** `@require_auth` below the decorator, then `with guarded():` around the question to `Permissions`.
5. **A new error code:** `ApiErrorCode` in `back/src/dto/base.py`, its value beginning with `api_error_code.`, and a
   text under `apiError.api_error_code` in both `front/src/locales/{de,en}/translation.json`.
6. **Tests of the route** in `back/test/integration/`: status, code, who may, the shape of the answer. The tables:
   - `back/test/integration/test_openapi.py`: the path in `test_every_path_is_in_the_spec`, and its `operation_id`.
   - `back/test/integration/test_reads_do_not_write.py`: for a GET, an address that answers 200.
   - `back/test/integration/test_budgets.py`: for a hot path or a polled GET, `self.cost(...)` for a small and a large evening, then
     `assert_no_growth` and `assert_at_most`.
7. **Client:** `cd front && npm run gen:api`, then `npx tsc -b` there and fix the call sites it names, without casts.
8. **Fixtures,** if an answer changed: `venv/bin/python -m back.test.export_wire_fixtures`. An endpoint the
   frontend's tests need gets recorded in `back/test/export_wire_fixtures.py`.
9. **In the frontend** a view sends a change through `useChange` and reports it in `front/src/lib/api/changes.ts`, which
   refetches what it alters.

## Traps

- A module or route commits only through `commit_before_slow_work()`, ahead of slow work; a GET writes nothing.
- A field that every pan carries is read for whole lists: load it in the list's query, or the budgets fail.
- `RequestDto` refuses unknown fields. A new required one breaks the pages still open during an update.

## Done when

- The module's and the route's tests, then
  `venv/bin/python -m unittest back.test.integration.test_openapi back.test.integration.test_reads_do_not_write back.test.integration.test_budgets back.test.unit.test_architecture`
- `cd front && npx vitest run src/locales` after a new error code
- `./check.sh`
