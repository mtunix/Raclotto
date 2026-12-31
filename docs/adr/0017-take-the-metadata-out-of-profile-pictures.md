# Take the metadata out of profile pictures

- Status: accepted; how the database file loses what was replaced superseded by 0033
- Date: 2026-12-24

## Context

A profile picture is served at a public address (0010). The browser sends one that is small enough as it is, and
earlier versions sent every one so: some hold where and when a photo was taken. Pan photos are cleaned on the
server already (0015), but those are JPEGs the browser has drawn anew. A profile picture comes straight from a
camera or an app, as JPEG, PNG or WebP. Leaving out all that isn't pixels would turn some of them on their side and
make a phone's wide colours pale.

## Decision

- **Everything `ProfilePictures` stores goes through `clean_picture`,** uploaded or generated. As in 0015 it copies
  what draws the picture and leaves out the rest, without an image library. It goes by the first bytes, not by the type
  a picture was sent as, and corrects that. What it can't read is refused with a code of its own.
- **How a picture is turned stays,** as one number in an EXIF block made from constants, in the place it had, so each
  browser goes by it or ignores it as before.
- **Its colour profile is made anew** (`colour_profile.py`): the numbers that say how colours look are copied, the
  device, its maker, the date and all texts are not. Dropping it would change the colours; copying it could tell whose
  screen it was made for.
- **Where a file says either several times, Chrome's choice counts:** the first block, whatever is in it. Taking a
  later one because the first says nothing would turn a picture that everyone sees upright.
- **A picture that stops early is completed with the end marker,** a JPEG between two segments or within its image
  data, a PNG after a whole chunk. Browsers show what there is of it, so refusing it would leave a stored one with its
  place. Chrome draws the missing part of a JPEG grey then, not transparent. Cut off inside a segment or a chunk, it is
  refused: what is in that part can't be told.
- **An upload is cleaned outside a transaction,** as one holds the write lock (0007). Without an account, that takes a
  right invite or join code, which is checked before and, as it may be used up or closed meanwhile, again afterwards.
  Each part of a file is read once, so the worst 2 MB found take half a second. Pan photos, a tenth of that size, are
  cleaned inside the transaction.
- **Animations stay animations.** Their frames are copied, and what stands between them is not.
- **Stored pictures are cleaned by the app at its start,** not by a revision: revisions import no app code, and three
  parsers frozen into one would be a second copy to keep right. The revision adds `is_clean`, false for every
  picture there is, which also makes the copy of the database (0011). Then `clean_stored` cleans one picture a
  transaction, before the server listens. If it is stopped, the next start goes on with the rest. Nothing in it stops
  the start: a row that can't be read is logged and passed over, and an error on writing ends the pass until the next.
- **Afterwards the WAL file is emptied, at every start.** A server that is killed, or stopped with SIGTERM, leaves it
  behind with the pictures as they were uploaded. If something else has the database open, that is logged and the next
  start tries again.
- **A picture that changes gets a new key,** since browsers keep the old address for a year. Only
  `profile_picture_history` holds keys, so nothing else has to follow. One without metadata keeps its bytes and its
  key.
- **A stored picture that can't be cleaned stays,** with its metadata and at its address: a broken file, or a GIF,
  which earlier versions took. Each start tries again and logs which ones and why. It is never sent to the image model;
  generating from it is refused until its user chooses another one to start from.

Rejected: Pillow, for the reason in 0015; encoding pictures anew, which loses quality and needs it too; cleaning each
picture when it is first asked for, since a GET doesn't write (0012).

## Consequences

- The first start after the update takes some seconds longer: 5 seconds with 570 pictures, fifty of them half a
  megabyte.
- A page left open over the update shows initials for the old addresses until it loads the users again.
- The copy made before the migration and every earlier backup hold the pictures as they were; the README says to
  delete them. The database file and the WAL no longer hold what the pass replaced: it has SQLite overwrite what it
  frees. That says nothing about pages freed before, by something else that was deleted: they are overwritten only
  where SQLite was built with `SECURE_DELETE`, as Debian's and Ubuntu's are, and otherwise once they are used again.
- Anything appended to a JPEG that has no end marker stays if it holds no marker, such as the trailer some phones
  write: it can't be told from image data.
- Guaranteed is what 0015 guarantees, no more: the numbers of a profile are copied, and those of a screen that was
  measured on its own are as rare as it is. Nor does it look at what the picture shows.
- Pan photos still lose how they are turned and their colour profile, as in 0015: the browser has applied both.
- A JPEG's gain map for bright screens (Ultra HDR) goes, as it is a second picture after the first one's end: the
  picture looks as it did on any other screen. The marks some image models leave to say that they drew a picture go
  too.
