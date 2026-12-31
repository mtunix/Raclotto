"""Ingredient names: when ingredients of different catalogs count as the same.

    same_name(ingredient.name)   # "potato" for " Potato ", None for a nameless one

Every session has its own catalog, so whatever spans sessions (a party's dashboard, all time's,
its shared ingredient of the hour, twin pans) matches ingredients by name: as ``clean_name`` leaves it,
without case. Only rows stored before names were required have none, and they match nothing.
"""

from back.src.interactor.names import clean_name


def same_name(name: str | None) -> str | None:
    """The key two ingredients share when they count as the same across catalogs."""
    return clean_name(name).casefold() if name is not None else None
