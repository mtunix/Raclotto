"""The guides for agents name only what exists: paths, modules, npm scripts and ADRs.

They are the CLAUDE.md files, the project's skills and docs/operations.md; the shared settings are read too. Only
what is marked as code counts, and of that only what is plainly a path: it ends in a known extension or a slash, or
starts with a folder that is there. What holds a placeholder (`<key>`, `...`, `$name`) is left alone. A path may
start at the repository's root or at the folders its guide says; a glob needs one match.
"""

import json
import re
import unittest
from collections.abc import Iterator
from itertools import product
from pathlib import Path

ROOT = Path(__file__).parents[3]
# Loaded by every session of every agent, whatever it is about.
ROOT_GUIDE_BYTES = 8000

BACK = ("back/src/", "back/")
FRONT = ("front/src/", "front/")
# Each guide, and where its paths may start besides the root.
GUIDES = {
    "CLAUDE.md": ("back/", "front/"),
    "back/CLAUDE.md": ("back/src/", "back/src/interactor/", "back/"),
    "front/CLAUDE.md": FRONT,
    "docs/operations.md": ("front/", ".github/workflows/"),
}
SKILL_BASES = (*BACK, *FRONT)

# Made by the setup, a build or a server, so a fresh checkout has none of them.
FOLDERS_NOT_COMMITTED = ("venv/", "front/node_modules/", "front/.vitest/", "static/", "instance/", "backups/")
FILES_NOT_COMMITTED = (".claude/settings.local.json",)

EXTENSION = re.compile(r"\.(css|example|html|ini|json|mako|md|mjs|py|sh|sql|toml|tsx?|txt|ya?ml)$")
NO_EXTENSION = (
    ".dockerignore",
    ".git-blame-ignore-revs",
    ".gitignore",
    ".nvmrc",
    ".python-version",
    "Caddyfile",
    "Dockerfile",
)
PLACEHOLDER = re.compile(r"[<>$…]|\.\.\.")


def guides() -> dict[str, tuple[str, ...]]:
    skills = sorted((ROOT / ".claude").glob("skills/**/*.md"))
    return {**GUIDES, **{skill.relative_to(ROOT).as_posix(): SKILL_BASES for skill in skills}}


def npm_scripts() -> set[str]:
    return set(json.loads((ROOT / "front/package.json").read_text())["scripts"])


def code_in(text: str) -> Iterator[str]:
    """What stands in backticks and code blocks, one span or line at a time."""
    for part in re.split(r"^```\w*$(.*?)^```$", text, flags=re.MULTILINE | re.DOTALL)[1::2]:
        yield from part.splitlines()
    prose = re.sub(r"^```.*?^```$", "", text, flags=re.MULTILINE | re.DOTALL)
    yield from (span.replace("\n", " ") for span in re.findall(r"`([^`]+)`", prose))


def words(code: str) -> list[str]:
    return [word.strip("\"'(),;") for word in code.split("  #")[0].split()]


def spelled_out(path: str) -> list[str]:
    """`locales/{de,en}/x.json` as the paths it stands for."""
    parts = [part.split(",") for part in re.split(r"[{}]", path)]
    return ["".join(choice) for choice in product(*parts)] if "{" in path else [path]


def exists(path: str, bases: tuple[str, ...]) -> bool:
    if path in FILES_NOT_COMMITTED or f"{path}/".startswith(FOLDERS_NOT_COMMITTED):
        return True
    path = path.removeprefix("./").rstrip("/")
    return any(any(ROOT.glob(base + path)) for base in ("", *bases))


def is_path(word: str, bases: tuple[str, ...]) -> bool:
    # `/api/health` is an address, `~/x` and `../x` lie outside, `-x` is an option, `*.x` a kind of file.
    if not re.fullmatch(r"(\./)?[\w.@*{},-]+(/[\w.@*{},-]+)*/?", word) or word.startswith(("-", "..", "*.")):
        return False
    named = EXTENSION.search(word) or word.endswith("/") or word.rpartition("/")[2] in NO_EXTENSION
    return bool(named) or ("/" in word and exists(word.partition("/")[0], bases))


def missing(text: str, bases: tuple[str, ...], scripts: set[str]) -> list[str]:
    """What the text names and the repository doesn't have."""
    found: list[str] = []
    for code in code_in(text):
        for word in words(code):
            if PLACEHOLDER.search(word):
                continue
            if re.fullmatch(r"back(\.\w+)+", word):
                module = word.replace(".", "/")
                if not exists(f"{module}.py", ()) and not exists(f"{module}/__init__.py", ()):
                    found.append(word)
            elif is_path(word, bases):
                found += [path for path in spelled_out(word) if not exists(path, bases)]
        found += [f"npm run {name}" for name in re.findall(r"npm run ([\w:-]+)", code) if name not in scripts]
    for numbers in re.findall(r"ADR (\d{4}(?:(?:, | and )\d{4})*)", text):
        found += [f"ADR {n}" for n in re.findall(r"\d{4}", numbers) if not exists(f"docs/adr/{n}-*.md", ())]
    return found


class GuidesTest(unittest.TestCase):
    def test_they_name_only_what_exists(self):
        for guide, bases in guides().items():
            with self.subTest(guide):
                self.assertEqual(
                    missing((ROOT / guide).read_text(), bases, npm_scripts()), [], f"{guide} names what isn't there"
                )

    def test_the_shared_settings_name_only_what_exists(self):
        settings = json.loads((ROOT / ".claude/settings.json").read_text())
        hooks = [hook for groups in settings["hooks"].values() for group in groups for hook in group["hooks"]]
        named = [rule.removeprefix("Bash(").removesuffix(")") for rule in settings["permissions"]["allow"]]
        named += [arg.removeprefix("${CLAUDE_PROJECT_DIR}/") for hook in hooks for arg in hook["args"]]

        self.assertEqual(missing("\n".join(f"`{name}`" for name in named), (), npm_scripts()), [])

    def test_the_root_guide_stays_short(self):
        size = (ROOT / "CLAUDE.md").stat().st_size
        self.assertLess(
            size, ROOT_GUIDE_BYTES, "every session loads it: move what one side needs to back/ or front/CLAUDE.md"
        )

    def test_what_counts_as_missing(self):
        text = """`gone.py`, `interactor/gone.py`, `back/gone/`, `front/{src,gone}/`, `back/gone*.py`, ADR 0001 and 9999
        ```bash
        cd front && npm run gone && npm run build   # gone.py in a comment
        venv/bin/python -m back.src.gone
        ```
        """.replace("        ", "")
        gone = ["gone.py", "interactor/gone.py", "back/gone/", "front/gone/", "back/gone*.py", "back.src.gone"]
        self.assertCountEqual(missing(text, BACK, {"build"}), [*gone, "npm run gone", "ADR 9999"])

    def test_placeholders_and_other_words_are_no_paths(self):
        text = """gone.py without marks, `<key>_evaluator.py`, `back/src/api/<name>_api.py`, `/api/health`,
        `*.gone.ts`, `origin/dev`, `RollError.Kind`, `.then/.catch`, `text/html`, `~/gone.md`, `self.call(...)`,
        `2026.01`, `instance/demo.db`, `venv/bin/ruff`, `front/src/**/*.css`, `npm run <script>`"""
        self.assertEqual(missing(text, BACK, set()), [])


if __name__ == "__main__":
    unittest.main()
