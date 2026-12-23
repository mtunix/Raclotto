# Serve pictures from public, unguessable addresses

- Status: accepted
- Date: 2026-12-23

## Context

A profile picture was a data URL inside every answer that shows a user. The dashboard, refetched all
evening, sent every picture of every user with it: 53 MB with three 1 MB pictures for each of ten
users. A browser can cache a picture that has an address, but an `<img>` sends no bearer token, and
the app has no cookies.

## Decision

- Answers carry a picture's address, `/api/pictures/<key>`. The key is 128 random bits, made with the
  picture, so whoever has the address may see the picture and nobody can guess one.
- The address never serves anything else, so browsers keep it for a year. A new picture has a new key.
- The route sits beside the typed endpoints (`App.serve_picture`), not among them: it answers bytes,
  asks for no token, and no generated client calls it.
- The pictures stay in the database, so one file is still the whole backup. Their column is deferred:
  only serving one, or generating from one, reads it.
- The browser scales a picture down to 512 px before sending it.

## Consequences

- A picture's address keeps working for someone who has signed out or was sent the link. Pictures a
  user replaced stay in their history and keep their address.
- The oldest rows may hold a path instead of a picture. They get no key and show the user's initial.
