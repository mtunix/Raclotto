"""The written rules of the backend that its source can be held to. Reads it with `ast` and starts nothing.

An import counts wherever it stands: in a function, under `TYPE_CHECKING`, relative or renamed; a module that needs
another only for its types depends on it all the same. Names are followed through imports (`from x import y as z`), not
through assignments (`z = y`), what a function returns, `getattr` or `setattr` with a computed name, or `importlib`; SQL
written as text isn't read either.

An exception names the place and why the rule doesn't mean it, and fails once nothing needs it. `BROKEN_TODAY` is no
exception: the rule means those places and they break it. Repair one and take it out; never add one.
"""

import ast
import unittest
from collections.abc import Collection, Iterable, Iterator, Mapping
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from types import MappingProxyType

BACK = Path(__file__).parents[2]
APP = "back.src."
MIGRATIONS = "back.migrations."

BROKEN_TODAY = {
    "interactor/profile_pictures.py:image_generator": "reads GOOGLE_GENAI_API_KEY from the environment itself",
    "interactor/achievement_evaluators/connoisseur_evaluator.py": "queries every ingredient's name itself",
}


@dataclass(frozen=True)
class Finding:
    file: str
    # The function or method it is in, qualified; empty at the module's top.
    function: str
    line: int
    what: str

    def __str__(self) -> str:
        folder = "back/" if self.file.startswith("migrations/") else "back/src/"
        return f"  {folder}{self.file}:{self.line} {self.function}: {self.what}"

    def at(self, place: str) -> bool:
        file, _, function = place.partition(":")
        return self.file == file and f"{self.function}.".startswith(f"{function}." if function else "")


class Source:
    """One parsed module and what the names in it were imported as."""

    def __init__(self, path: Path):
        self.file = path.relative_to(BACK).as_posix().removeprefix("src/")
        self.tree = ast.parse(path.read_text(encoding="utf-8"))
        self._package = ".".join(("back", *path.relative_to(BACK).parent.parts))
        self.nodes = tuple(ast.walk(self.tree))
        self._parents = {child: parent for parent in self.nodes for child in ast.iter_child_nodes(parent)}
        # (what was imported, where): a module, or a module and the name taken from it.
        self.imports: list[tuple[str, ast.AST]] = []
        self._origins: dict[str, str] = {}
        for node in self.nodes:
            if isinstance(node, ast.Import):
                for alias in node.names:
                    self.imports.append((alias.name, node))
                    self._origins[alias.asname or alias.name.partition(".")[0]] = (
                        alias.name if alias.asname else alias.name.partition(".")[0]
                    )
            elif isinstance(node, ast.ImportFrom):
                for alias in node.names:
                    origin = f"{self._module(node)}.{alias.name}"
                    self.imports.append((origin, node))
                    self._origins[alias.asname or alias.name] = origin

    def _module(self, node: ast.ImportFrom) -> str:
        if node.level == 0:
            return node.module or ""
        parents = self._package.split(".")
        return ".".join([*parents[: len(parents) - node.level + 1], *([node.module] if node.module else [])])

    def origin(self, node: ast.AST) -> str:
        """What an expression goes back to: `e.get` is `os.environ.get` after `from os import environ as e`."""
        if isinstance(node, ast.Name):
            return self._origins.get(node.id, node.id)
        if isinstance(node, ast.Attribute):
            return f"{self.origin(node.value)}.{node.attr}"
        if isinstance(node, ast.Call):
            return f"{self.origin(node.func)}()"
        return "?"

    def above(self, node: ast.AST) -> Iterator[ast.AST]:
        while node in self._parents:
            node = self._parents[node]
            yield node

    def finding(self, node: ast.AST, what: str | None = None) -> Finding:
        scopes = [n.name for n in (node, *self.above(node)) if isinstance(n, ast.ClassDef | ast.FunctionDef)]
        return Finding(self.file, ".".join(reversed(scopes)), getattr(node, "lineno", 0), what or ast.unparse(node))

    def each[T: ast.AST](self, kind: type[T]) -> Iterator[T]:
        return (node for node in self.nodes if isinstance(node, kind))


@cache
def sources(folder: str = "src") -> tuple[Source, ...]:
    return tuple(Source(path) for path in sorted((BACK / folder).rglob("*.py")))


def source(file: str) -> Source:
    return next(each for each in sources() if each.file == file)


def constant(file: str, name: str) -> tuple[str, ...]:
    """The strings of a tuple assigned at the top of a module."""
    for node in source(file).each(ast.Assign):
        if [ast.unparse(target) for target in node.targets] == [name]:
            return tuple(ast.literal_eval(node.value))
    raise AssertionError(f"{file} has no {name} any more; this test reads it")


CATEGORIES = frozenset(constant("interactor/diet.py", "CATEGORIES"))
ALLERGENS = frozenset({*constant("interactor/diet.py", "SUBSTANCES"), "allergens_checked"})


def flag_reads(source: Source, flags: Collection[str]) -> Iterator[Finding]:
    """Where a module looks at one of these flags of a user or an ingredient, in Python or in a query."""
    text = {node.value for node in source.each(ast.Constant) if isinstance(node.value, str)}
    named = (*(origin for origin, _ in source.imports), *map(source.origin, source.each(ast.Attribute)))
    lists_flags = not text.isdisjoint(flags) or any(
        origin.endswith((".diet.CATEGORIES", ".diet.SUBSTANCES")) for origin in named
    )
    for node in source.nodes:
        if isinstance(node, ast.Attribute) and isinstance(node.ctx, ast.Load) and node.attr in flags:
            parent = next(source.above(node))
            # `vegan=user.vegan` hands the flag on as it is, and a row or a DTO may look at its own.
            copied = isinstance(parent, ast.keyword) and parent.arg == node.attr
            own = source.file.startswith(("dto/", "entity/")) and ast.unparse(node.value) == "self"
            if not copied and not own:
                yield source.finding(node)
        elif isinstance(node, ast.Call):
            called = source.origin(node.func).rpartition(".")[2]
            if called == "filter_by" and any(keyword.arg in flags for keyword in node.keywords):
                yield source.finding(node)
            if called in ("getattr", "attrgetter") and node.args:
                name = node.args[-1] if called == "attrgetter" else node.args[1]
                if name.value in flags if isinstance(name, ast.Constant) else lists_flags:
                    yield source.finding(node)


class RuleTest(unittest.TestCase):
    def hold(
        self,
        rule: str,
        found: Iterable[Finding],
        exceptions: Mapping[str, str] = MappingProxyType({}),
        broken: str | None = None,
    ) -> None:
        findings = list(found)
        excused = {*exceptions, *([broken] if broken else [])}
        breaking = [finding for finding in findings if not any(finding.at(place) for place in excused)]
        if breaking:
            lines = "\n".join(map(str, breaking))
            self.fail(f"{rule}\nBroken in:\n{lines}")
        unused = [place for place in excused if not any(finding.at(place) for finding in findings)]
        self.assertEqual(unused, [], "no longer needed, take it out of the exceptions or of BROKEN_TODAY")
        self.assertTrue(broken is None or broken in BROKEN_TODAY)


class LayerTest(RuleTest):
    BASE = ("driver.clock", "driver.database")
    # What a layer may import from the app, besides itself. The driver's other modules wire all of them together.
    LAYERS: Mapping[str, tuple[str, ...]] = {
        "entity": BASE,
        "repository": (*BASE, "entity"),
        "interactor": (*BASE, "entity", "repository", "auth.password"),
        "dto": ("entity", "interactor"),
        "auth": ("api.base_api", "entity", "repository"),
        "api": ("auth", "dto", "entity", "interactor", "repository", "version"),
        "driver.clock": (),
        "driver.config": ("driver.clock",),
        "driver.database": ("driver.revision",),
        "driver.frontend_build": (),
        "driver.revision": (),
        "driver.security_headers": (),
        "driver.slow_requests": (),
    }

    # What starts the app, wires its layers together or stands apart; free to import anything.
    ABOVE = (
        *("main", "dev", "demo", "backup", "version", "__init__"),
        *("driver.app", "driver.migrations", "driver.seed_data", "driver.seeding", "driver.__init__"),
    )

    def test_every_module_has_its_layer(self):
        modules = [source.file.removesuffix(".py").replace("/", ".") for source in sources()]
        self.assertEqual(
            [module for module in modules if not any(_within(module, name) for name in (*self.LAYERS, *self.ABOVE))],
            [],
            "Say in LAYERS what a new module or package may import, or name it in ABOVE if it may import everything.",
        )

    def test_a_layer_imports_only_what_lies_below_it(self):
        def upward() -> Iterator[Finding]:
            for source in sources():
                module = source.file.removesuffix(".py").replace("/", ".")
                layer = next((name for name in self.LAYERS if _within(module, name)), None)
                if layer is None:
                    continue
                for origin, node in source.imports:
                    imported = origin.removeprefix(APP)
                    if origin.startswith(APP) and not any(_within(imported, a) for a in (layer, *self.LAYERS[layer])):
                        yield source.finding(node)

        self.hold(
            "Layers: api > dto > interactor > repository > entity > the driver's database and clock; a handler leaves "
            "the database to the modules it calls (back/CLAUDE.md, Layers; ADR 0008).",
            upward(),
            {
                "api/base_api.py": "owns the request's transaction (ADR 0008)",
                "api/health_api.py": "asks whether the database answers",
                "api/openapi.py:main": "builds an app to read its routes",
            },
        )

    def test_an_achievements_rule_never_queries(self):
        self.hold(
            "An achievement's rule judges the `History` that `Achievements.record` loads once for everybody; one that "
            "queries itself may do it for each member on each roll (back/CLAUDE.md, Rules with one owner; ADR 0002).",
            (
                source.finding(node)
                for source in sources()
                if source.file.startswith("interactor/achievement_evaluators/")
                for origin, node in source.imports
                if _within(origin, APP + "repository") or _within(origin, APP + "driver")
            ),
            broken="interactor/achievement_evaluators/connoisseur_evaluator.py",
        )

    def test_a_migration_imports_nothing_of_the_app(self):
        self.hold(
            "A revision freezes the data it needs: the app it would import is another one by the time somebody "
            "upgrades (back/CLAUDE.md, Schema; ADR 0004).",
            (
                source.finding(node)
                for source in sources("migrations")
                if source.file.startswith("migrations/versions/")
                for origin, node in source.imports
                if _within(origin, "back")
            ),
        )


def _within(module: str, package: str) -> bool:
    return module == package or module.startswith(package + ".")


class TransactionTest(RuleTest):
    def test_only_the_endpoint_commits(self):
        self.hold(
            "Handlers, modules and repositories flush; the endpoint commits, or a failed request leaves half of it "
            "behind (ADR 0008). Ahead of slow work there is `commit_before_slow_work()`.",
            (
                source.finding(node)
                for source in sources()
                for node in source.each(ast.Attribute)
                if node.attr == "commit" or source.origin(node).endswith("session.begin")
            ),
            {
                "api/base_api.py:one_transaction": "is the endpoint's commit",
                "driver/database.py:commit_before_slow_work": "is the one early commit ADR 0008 allows",
                "driver/seeding.py": "runs at startup, outside a request",
                "demo.py:fill": "is a command of its own, on a database of its own",
                "interactor/profile_pictures.py:ProfilePictures._clean_each": "runs at startup, one picture at a time",
            },
        )

    def test_nothing_goes_past_the_session(self):
        def bypassing(source: Source) -> Iterator[Finding]:
            for node in source.each(ast.Attribute):
                if node.attr in ("engine", "engines", "get_engine", "get_bind"):
                    yield source.finding(node)
            for call in source.each(ast.Call):
                if source.origin(call.func) in ("sqlite3.connect", "sqlalchemy.create_engine"):
                    yield source.finding(call)

        self.hold(
            "A write that goes past `db.session` leaves the revision as it is, and open screens keep the old answer "
            "(ADR 0013).",
            (finding for source in sources() for finding in bypassing(source)),
            {
                "driver/app.py": "hands the engine to the slow-request log, which only listens",
                "driver/migrations.py:migrate": "runs before the first request",
                "driver/database.py:wipe_traces": "rebuilds the file and empties the WAL at startup; no row changes",
                "backup.py:_fill": "only reads the live database",
                "backup.py:back_up": "opens the copy",
                "backup.py:stream": "opens the copy",
                "demo.py:_make_room": "looks at the demo's own file before replacing it",
            },
        )


class DietTest(RuleTest):
    RULE = (
        "`Diet` alone translates between what people eat or avoid and what an ingredient is; people with allergies "
        "rely on it, so ask it instead of reading the flags (ADR 0001, 0014, 0016)."
    )

    def found(self, flags: Collection[str]) -> Iterator[Finding]:
        return (f for source in sources() if source.file != "interactor/diet.py" for f in flag_reads(source, flags))

    def test_only_diet_reads_allergens(self):
        self.hold(self.RULE, self.found(ALLERGENS))

    def test_only_diet_reads_categories(self):
        evaluators = "interactor/achievement_evaluators/"
        what_was_on_it = "counts what was on a pan, and decides nothing about who may eat it"
        self.hold(
            self.RULE,
            self.found(CATEGORIES),
            {
                f"{evaluators}biotonne_evaluator.py": what_was_on_it,
                f"{evaluators}japan_evaluator.py": what_was_on_it,
                f"{evaluators}steakholder_evaluator.py": what_was_on_it,
            },
        )


class OwnershipTest(RuleTest):
    OWNER = ("user_id", "created_by_user_id", "session_creator_id")

    def test_no_route_decides_who_may(self):
        def deciding(source: Source) -> Iterator[Finding]:
            # Names given to the signed-in user.
            users = {
                ast.unparse(target)
                for node in source.each(ast.Assign)
                if source.origin(node.value).endswith(".get_current_user()")
                for target in node.targets
            }
            for comparison in source.each(ast.Compare):
                # Whether something is there says nothing about whose it is.
                if any(isinstance(side, ast.Constant) and side.value is None for side in comparison.comparators):
                    continue
                if any(
                    (isinstance(part, ast.Attribute) and part.attr in self.OWNER)
                    or (isinstance(part, ast.Name) and part.id in users)
                    or source.origin(part).endswith(".get_current_user()")
                    for part in ast.walk(comparison)
                ):
                    yield source.finding(comparison)
            for node in source.each(ast.Attribute):
                # `body.is_admin` is what an admin asks to change.
                if node.attr == "is_admin" and ast.unparse(node.value) != "body":
                    yield source.finding(node)

        self.hold(
            "Who may change what is `Permissions`'s question; a route asks it inside `with guarded():` "
            "(back/CLAUDE.md, Rules with one owner; ADR 0018).",
            (finding for source in sources() if source.file.startswith("api/") for finding in deciding(source)),
        )


class SingleOwnerTest(RuleTest):
    def test_only_pan_photos_writes_a_photo(self):
        def writing(source: Source) -> Iterator[Finding]:
            for call in source.each(ast.Call):
                called = source.origin(call.func)
                statement = called.rpartition(".")[2] in ("insert", "update", "delete")
                if called.endswith(".PanPhoto") or (
                    statement and any(source.origin(arg).endswith((".PanPhoto", ".photo")) for arg in call.args)
                ):
                    yield source.finding(call)
                if called == "setattr" and any(isinstance(a, ast.Constant) and a.value == "photo" for a in call.args):
                    yield source.finding(call)
                if called.endswith(".Pan") and any(keyword.arg == "photo" for keyword in call.keywords):
                    yield source.finding(call)
            for node in source.each(ast.Attribute):
                if isinstance(node.ctx, ast.Store | ast.Del) and "photo" in (
                    node.attr,
                    getattr(node.value, "attr", None),
                ):
                    yield source.finding(node)

        self.hold(
            "`PanPhotos` alone writes a pan's photo: only what went through `clean_jpeg` may be stored, since it is "
            "served to anybody with its address (ADR 0015).",
            (
                finding
                for source in sources()
                if source.file != "interactor/pan_photos.py"
                for finding in writing(source)
            ),
        )

    def test_only_config_reads_the_environment(self):
        environment = ("os.environ", "os.environb", "os.getenv", "os.getenvb", "dotenv.dotenv_values")
        handed_on = "hands the environment to `driver/config.py`"
        self.hold(
            "`driver/config.py` alone reads the environment, so that every setting is checked at startup and listed in "
            "one place (back/CLAUDE.md, Rules with one owner).",
            (
                source.finding(node)
                for source in (*sources(), *sources("migrations"))
                for node in source.nodes
                if isinstance(node, ast.Name | ast.Attribute) and source.origin(node) in environment
            ),
            {
                "main.py": handed_on,
                "dev.py": handed_on,
                "backup.py": handed_on,
                "demo.py": handed_on,
                "driver/clock.py:use_timezone": "sets the process's time zone",
                "migrations/env.py": "the `alembic` command has no app to configure",
            },
            broken="interactor/profile_pictures.py:image_generator",
        )

    def test_no_achievement_is_singled_out(self):
        keys = {
            target.id
            for node in source("entity/achievement.py").each(ast.ClassDef)
            if node.name == "AchievementKey"
            for assignment in node.body
            if isinstance(assignment, ast.Assign)
            for target in assignment.targets
            if isinstance(target, ast.Name)
        }
        titles = {
            keyword.value.value
            for node in source("driver/seed_data.py").each(ast.Call)
            for keyword in node.keywords
            if keyword.arg == "title" and isinstance(keyword.value, ast.Constant)
        }
        self.assertGreater(min(len(keys), len(titles)), 20, "this test reads the keys and titles there")
        names: set[object] = {*keys, *titles}

        def naming(source: Source) -> Iterator[Finding]:
            for node in source.each(ast.Attribute):
                if source.origin(node.value).endswith(".achievement.AchievementKey") and node.attr in keys:
                    yield source.finding(node)
            # Several are everyday words ("duel", "japan"), so a string counts only where it is compared.
            for text in source.each(ast.Constant):
                if text.value in names and any(
                    isinstance(above, ast.Compare | ast.MatchValue) for above in source.above(text)
                ):
                    yield source.finding(text)

        self.hold(
            "What is special about an achievement is in its evaluator, registered under its key "
            "(back/CLAUDE.md, Rules with one owner; ADR 0002).",
            (finding for source in sources() for finding in naming(source)),
            {
                "interactor/achievement_registry.py": "registers the evaluators",
                "driver/seed_data.py": "defines the achievements",
                "interactor/card_frames.py": "says which of them unlock an accent texture",
            },
        )
