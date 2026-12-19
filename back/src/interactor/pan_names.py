"""Pan names: the "<Adjective> Raclotto Pan" a pan gets without a name given, in its author's language.

    unique_pan_name(taken, "de", rng)  # "Knusprige Raclotto-Pfanne"
    unique_pan_name(taken, "en", rng)  # "Crispy Raclotto Pan"

English adjectives come from wonderwords; German ones from ``GERMAN_ADJECTIVES``, already
inflected for "Pfanne". A name's adjective stays unique among ``taken`` while its language's list
lasts; names in another language don't use any of it up.
"""

import random
from collections.abc import Collection
from functools import cache

from wonderwords import RandomWord

SUFFIXES = {"de": " Raclotto-Pfanne", "en": " Raclotto Pan"}
# A user's language when nothing else is known, as in UserDto.
FALLBACK_LANGUAGE = "de"

# Feminine nominative without article, the form "… Raclotto-Pfanne" takes.
GERMAN_ADJECTIVES = (
    "Abenteuerliche", "Alpine", "Anmutige", "Aromatische", "Atemberaubende", "Aufregende",
    "Ausgefallene", "Ausgelassene", "Außergewöhnliche", "Bärenstarke", "Bäuerliche", "Behagliche",
    "Beschwingte", "Bezaubernde", "Blitzschnelle", "Blumige", "Bodenständige", "Brillante",
    "Brodelnde", "Brutzelnde", "Bunte", "Butterweiche", "Charmante", "Cremige", "Dampfende",
    "Deftige", "Delikate", "Duftende", "Dynamische", "Edle", "Ehrgeizige", "Eifrige", "Eigenwillige",
    "Einzigartige", "Elegante", "Energische", "Entspannte", "Erhabene", "Erlesene", "Exotische",
    "Fabelhafte", "Famose", "Fantastische", "Farbenfrohe", "Feierliche", "Feine", "Festliche",
    "Feurige", "Fidele", "Flauschige", "Fleißige", "Flinke", "Fluffige", "Freche", "Freundliche",
    "Fröhliche", "Frostige", "Fruchtige", "Funkelnde", "Galante", "Gebräunte", "Gediegene",
    "Geheime", "Geheimnisvolle", "Gemütliche", "Geniale", "Gerissene", "Geröstete", "Gesellige",
    "Gesprächige", "Gewagte", "Gewaltige", "Gigantische", "Glänzende", "Glorreiche", "Glückliche",
    "Glühende", "Goldbraune", "Goldene", "Goldige", "Gratinierte", "Großartige", "Großzügige",
    "Gutmütige", "Heitere", "Heldenhafte", "Herrliche", "Herzhafte", "Himmlische", "Hitzige",
    "Höfliche", "Hungrige", "Idyllische", "Kauzige", "Kecke", "Kernige", "Kesse", "Klassische",
    "Knackige", "Knusprige", "Kokette", "Kolossale", "Kompakte", "Königliche", "Kräftige",
    "Kreative", "Krosse", "Krümelige", "Kühne", "Kunterbunte", "Kuriose", "Kuschelige", "Lässige",
    "Launische", "Lebhafte", "Leckere", "Legendäre", "Leidenschaftliche", "Leuchtende",
    "Liebevolle", "Listige", "Lockere", "Luftige", "Lustige", "Magische", "Majestätische",
    "Malerische", "Markante", "Mächtige", "Meisterhafte", "Milde", "Mitternächtliche", "Mollige",
    "Monumentale", "Muntere", "Mutige", "Mysteriöse", "Neugierige", "Noble", "Nostalgische",
    "Opulente", "Originelle", "Pfiffige", "Philosophische", "Pikante", "Poetische", "Prächtige",
    "Prachtvolle", "Pralle", "Prickelnde", "Purpurne", "Quirlige", "Raffinierte", "Rasante",
    "Rebellische", "Reichhaltige", "Riesige", "Romantische", "Rosige", "Rote", "Rustikale",
    "Saftige", "Sagenhafte", "Samtige", "Sämige", "Schelmische", "Schillernde", "Schläfrige",
    "Schmackhafte", "Schmelzende", "Schnittige", "Schrullige", "Schwungvolle", "Seidige", "Selige",
    "Silberne", "Sonnige", "Spektakuläre", "Sportliche", "Spritzige", "Stattliche", "Stolze",
    "Strahlende", "Stürmische", "Sündige", "Sympathische", "Tapfere", "Temperamentvolle",
    "Tollkühne", "Traumhafte", "Trickreiche", "Triumphale", "Tüchtige", "Ulkige",
    "Unwiderstehliche", "Üppige", "Urige", "Verbotene", "Verführerische", "Vergnügte",
    "Verrückte", "Verschmitzte", "Verschneite", "Verspielte", "Verträumte", "Verwegene",
    "Vornehme", "Vorwitzige", "Wagemutige", "Warme", "Weihnachtliche", "Weise", "Weltberühmte",
    "Wilde", "Winterliche", "Winzige", "Wohlige", "Wonnige", "Wunderbare", "Wunderliche",
    "Wundersame", "Würzige", "Zappelige", "Zarte", "Zauberhafte", "Zierliche", "Zischende",
    "Zufriedene", "Zünftige",
)  # fmt: skip


def _language(language: str) -> str:
    language = language.lower()
    return language if language in SUFFIXES else FALLBACK_LANGUAGE


@cache
def adjectives(language: str) -> tuple[str, ...]:
    if _language(language) == "en":
        words = RandomWord().filter(include_parts_of_speech=["adjectives"])
        return tuple(sorted({word.capitalize() for word in words}))
    return tuple(sorted(set(GERMAN_ADJECTIVES)))


def unique_pan_name(taken: Collection[str], language: str, rng: random.Random) -> str:
    """A generated name whose adjective no name in ``taken`` has; any adjective once all are used."""
    suffix = SUFFIXES[_language(language)]
    words = adjectives(language)
    used = {name.removesuffix(suffix).casefold() for name in taken if name.endswith(suffix)}
    fresh = [adjective for adjective in words if adjective.casefold() not in used]
    return f"{rng.choice(fresh or words)}{suffix}"
