# Play a roll on a small WebGL stage of our own

- Status: accepted
- Date: 2026-12-29

## Context

A roll was covered by one of six animations, picked at random. Each was a tree of DOM nodes with styles of its own: on a
phone the tap froze the page for up to a second while they were built, and by the tenth pan everybody at the table had
seen them all, some twice in a row. They ran for a fixed time whatever the server did, and what they showed had nothing
to do with the pan that came.

An evening has twenty or thirty rolls. What makes them fun is that nobody knows what comes next, so there have to be
many scenes, and adding one has to be cheap.

## Decision

`front/src/features/generation/stage/` holds an engine, the scenes and a director, without React or the app's state.

- **A renderer of our own.** One canvas, one texture painted from the ingredients' `Drawing`s, everything flat in a few
  draw calls, and shaders for melting cheese, fire and trembling air. It is a few hundred lines and does only that.
- **A second renderer for browsers without WebGL,** or that took it away three times. `CanvasRenderer` paints the same
  list of shapes on a 2D canvas, with fewer pixels, as there the processor paints them. Scenes know nothing of it. It is
  loaded only where it is needed.
- **A scene is a pure function** of time, a seed and its cast. It draws into a list of shapes that needs no browser, so
  one test holds every scene to the same promises, and a new scene is one file and a line in `scenes/index.ts`.
- **It ends on the truth.** A scene starts with the tap, shows only ingredients the person may get, waits in whole beats
  of its motion, and once the answer is in ends with exactly the drawn ones in the pan.
- **A director chooses.** No scene comes again before all others had their turn, some join only later in the evening, and
  a rare one comes every eight to twelve rolls. It remembers on the device, over reloads.
- **Ready before the tap.** The chunk is loaded while the page is idle, and the next scene is painted and tried out in
  slices of a few milliseconds.
- **A still instead** of a scene for whoever asked for less motion, until the stage is ready, and on a device that stays
  below 20 frames a second even with the coarsest picture, until the page is loaded again.

Rejected:

- PixiJS or three.js: many times the size of the engine, for features a flat scene of three seconds has no use for.
- Lottie or video files: they can't show the pan's own ingredients, nor wait for the server.
- More DOM animations: laying out and compositing them is what froze the phones.

## Consequences

- Nothing on the stage can be read by a screen reader. It is decoration: the result that follows says everything.
- A scene ends at most 4.5 s after the answer (`LONGEST`). The shared screen holds a pan back for longer than that, so
  whoever raises one has to raise the other.
- A finish of gold, fire or cheese says only what the result says too. None may hint at a diet or an allergy.
- Browsers take a graphics context away when they please. Then the roll goes on with the still, and the page opens
  another stage, after the third loss one without WebGL.
- Whatever a `Picture` can hold, two renderers have to paint: a new kind of shape or style is work in both. They have to
  look alike, not the same; the 2D one leaves out the air that trembles from heat.
