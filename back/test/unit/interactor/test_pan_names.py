import random
import unittest

from back.src.interactor.pan_names import GERMAN_ADJECTIVES, SUFFIXES, adjectives, unique_pan_name


class TestUniquePanName(unittest.TestCase):
    def test_takes_an_adjective_no_name_has(self):
        for language, suffix in SUFFIXES.items():
            *taken, free = adjectives(language)

            name = unique_pan_name([f"{adjective}{suffix}" for adjective in taken], language, random.Random(0))

            self.assertEqual(name, f"{free}{suffix}", language)

    def test_compares_adjectives_regardless_of_case_and_ignores_renamed_pans(self):
        *taken, free = adjectives("en")
        names = [f"{adjective.upper()}{SUFFIXES['en']}" for adjective in taken] + [f"{free} pan, renamed"]

        self.assertEqual(unique_pan_name(names, "en", random.Random(0)), f"{free}{SUFFIXES['en']}")

    def test_repeats_once_every_adjective_is_used(self):
        names = [f"{adjective}{SUFFIXES['de']}" for adjective in adjectives("de")]

        self.assertIn(unique_pan_name(names, "de", random.Random(0)), names)

    def test_names_in_another_language_use_up_none_of_the_adjectives(self):
        *_, free = adjectives("de")
        english = [f"{adjective}{SUFFIXES['en']}" for adjective in adjectives("de")[:-1]]
        german = [f"{adjective}{SUFFIXES['de']}" for adjective in adjectives("de")[:-1]]

        self.assertNotEqual(unique_pan_name(english, "de", random.Random(0)), f"{free}{SUFFIXES['de']}")
        self.assertEqual(unique_pan_name(german, "de", random.Random(0)), f"{free}{SUFFIXES['de']}")

    def test_speaks_the_users_language(self):
        self.assertTrue(unique_pan_name([], "de", random.Random(0)).endswith(" Raclotto-Pfanne"))
        self.assertTrue(unique_pan_name([], "EN", random.Random(0)).endswith(" Raclotto Pan"))
        self.assertTrue(unique_pan_name([], "fr", random.Random(0)).endswith(" Raclotto-Pfanne"))


class TestGermanAdjectives(unittest.TestCase):
    def test_are_distinct_capitalized_and_inflected_for_pfanne(self):
        self.assertEqual(len(GERMAN_ADJECTIVES), len(set(GERMAN_ADJECTIVES)))
        for adjective in GERMAN_ADJECTIVES:
            self.assertTrue(adjective[0].isupper() and adjective.endswith("e"), adjective)
