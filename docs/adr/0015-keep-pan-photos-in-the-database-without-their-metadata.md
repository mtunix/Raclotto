# Keep pan photos in the database, without their metadata

- Status: accepted
- Date: 2026-12-23

## Context

An author can add a photo of the real pan. A phone writes the place, the time and its own name into every photo,
and the photo is served at a public address, as profile pictures are (0010). The browser draws a photo anew
before sending it, which drops all that, but a request can be made without the browser. The app has no image
library: Pillow was dropped as a large native dependency.

## Decision

- **The server takes the metadata out itself.** `clean_jpeg` (`interactor/clean_picture.py`) reads a JPEG's
  segments and copies only what draws the picture: tables, the frame header, the scans. Application segments,
  comments and everything after the end marker go, so nothing has to be known about a kind of metadata to drop
  it. A segment it doesn't know, it refuses, and one that is cut off; a photo that stops early is completed with the
  end marker (0017). Where a decoder would then take RGB for YCbCr or the reverse, it says
  which in an Adobe segment made from constants. `PanPhotos.put`, the only writer, stores nothing else.
- **JPEG only,** at most 200,000 bytes and 1280 pixels a side by the frame header, so a small file can't unpack to
  gigabytes on everyone's phone. The browser scales and encodes to fit.
- **A table of its own,** `pan_photo`, one row a pan, with the bytes in a deferred column: one file is still
  the whole backup, and no pan list reads a photo. In the table of profile pictures it would become its
  author's avatar.
- **The address is public and unguessable,** as in 0010. The upload dialog says so, and that the photo may appear in
  the recap's image, which is sent around.
- **Only its author adds or replaces a photo. Its author, the session's creator and admins remove it, also in a
  closed session:** the one exception to a closed session taking no changes. It may show someone who doesn't want it
  there, and nobody should have to reopen the evening for that.

Rejected: Pillow, which would decode untrusted files on the server for one check; files on disk, which a backup
of the database would miss; WebP, which Safari can't write.

## Consequences

- A photo's colours are read as sRGB and its pixels as they lie, since the colour profile and the orientation go too.
  The browser has applied both; a request made by hand can end up sideways.
- The recap's image leaves the app, so before each one the recap is asked for anew, and without an answer the image
  has no photos. One that was sent before the photo was removed can't be called back.
- Guaranteed is that no part of the file made for metadata is stored, so nothing a camera or an app wrote there,
  except what is appended to a photo without an end marker (0017); the browser always writes one. Not
  guaranteed is that nobody hides a message on purpose: scan data and the values in tables, used or not, are copied
  without being decoded, and what the picture shows stays anyway. Nor that every stored photo opens in a browser:
  only its author sees to that, and gets the "not loaded" box if not.
- A removed photo's address answers 404, but a browser that has shown it may keep it for a year, and it stays in
  backups and in the copies made before migrations until they are deleted.
- The database grows by up to 16 MB for an evening of 80 pans. The three copies (0011) grow with it. Nothing is
  cleaned up by age.
