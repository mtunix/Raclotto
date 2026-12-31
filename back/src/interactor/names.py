"""Names people type, or paste with whatever came along.

    clean_name(" Ka\\u0308se\\u200b ")   # "Käse", in its one normal form

One spelling for each name: NFC, any run of whitespace as one space, none at the ends, and nothing invisible. Only what
holds an emoji together stays, where it does: the joiner between two of them, the selector after one, the tags of
a flag. Every name in a request goes through it (``Name`` in ``dto/base.py``). Names stored before that are as they
were typed, so clean a stored one before comparing it.
"""

import re
import unicodedata

# What a joiner may join and a selector may follow: about Unicode's Extended_Pictographic, which Python doesn't know.
_PICTURE = (
    "[\u00a9\u00ae\u203c\u2049\u2122\u2139\u2194-\u2199\u21a9\u21aa\u231a\u231b\u2328\u23cf\u23e9-\u23fa\u24c2"
    "\u25aa\u25ab\u25b6\u25c0\u25fb-\u25fe\u2600-\u27bf\u2934\u2935\u2b05-\u2b07\u2b1b\u2b1c\u2b50\u2b55"
    "\u3030\u303d\u3297\u3299\U0001f000-\U0001faff][\ufe0e\ufe0f]?"
)
_EMOJI = (
    "\U0001f3f4[\U000e0030-\U000e0039\U000e0061-\U000e007a]+\U000e007f"  # the flag of a region
    "|[0-9#*]\ufe0f\u20e3"  # a keycap
    f"|{_PICTURE}(?:\u200d{_PICTURE})*"
)
_JOINER, _FIRST_TAG, _LAST_TAG = "\u200d", "\U000e0000", "\U000e0fff"
# A whole emoji, or what is only seen in one; and blanks, which Unicode counts as letters, marks or a symbol.
_EMOJI_OR_UNSEEN = re.compile(
    f"({_EMOJI})|[{_JOINER}{_FIRST_TAG}-{_LAST_TAG}\ufe00-\ufe0f"
    "\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2065\u2800\u3164\uffa0\ufff0-\ufff8]"
)


def clean_name(name: str) -> str:
    """``name`` as it is stored and compared; empty if nobody would see any of it."""
    if not name.isprintable():
        name = name.translate({ord(character): None for character in set(name) if _is_control(character)})
    return " ".join(unicodedata.normalize("NFC", _EMOJI_OR_UNSEEN.sub(r"\1", name)).split())


def _is_control(character: str) -> bool:
    # A tab or a line break is one too, but parts two words; the joiner and the tags may belong to an emoji.
    if character.isspace() or character == _JOINER or _FIRST_TAG <= character <= _LAST_TAG:
        return False
    return unicodedata.category(character) in ("Cc", "Cf", "Cs")
