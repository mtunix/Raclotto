import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).parents[3]
# Jobs that check nothing about the code: they commit new baselines, build and publish the image, and make the release.
OTHER_JOBS = {"screenshots", "image", "release"}
INSTALLS = {
    "python -m venv venv && venv/bin/pip install -r requirements-dev.txt",
    "python -m venv venv && venv/bin/pip install -r requirements.txt",
    "npm ci",
    "npm ci && npx playwright install --with-deps chromium",
}
ACTIONS = {"actions/checkout", "actions/setup-python", "actions/setup-node", "actions/upload-artifact"}


def check_jobs(workflow: str) -> dict[str, str]:
    """The text of each job that runs checks. No YAML parser is among the requirements; this file's layout is ours."""
    parts = re.split(r"^  ([\w-]+):\n", workflow.partition("\njobs:\n")[2], flags=re.MULTILINE)[1:]
    return {name: body for name, body in zip(parts[::2], parts[1::2], strict=True) if name not in OTHER_JOBS}


def commands(job: str) -> set[str]:
    """What the job's `run:` steps run; a step over several lines as one."""
    steps = re.findall(r"^( +)(?:- )?run: (.*)\n((?:\1 .*\n|\n)*)", job, flags=re.MULTILINE)
    return {" ".join(block.split()) if first[0] in "|>" else first for _, first, block in steps}


class CheckScriptTest(unittest.TestCase):
    def setUp(self):
        self.jobs = check_jobs((ROOT / ".github/workflows/ci.yml").read_text())
        self.script = (ROOT / "check.sh").read_text()

    def test_it_knows_every_check_ci_runs(self):
        in_ci = {command for job in self.jobs.values() for command in commands(job)}
        # Writes the coverage table into the run's summary.
        checks = {command for command in in_ci - INSTALLS if not command.startswith("node -e ")}

        self.assertEqual(checks, set(re.findall(r"^# CI: (.+)$", self.script, flags=re.MULTILINE)))

    def test_ci_uses_no_action_that_could_be_a_check(self):
        for name, job in self.jobs.items():
            with self.subTest(job=name):
                self.assertEqual(set(re.findall(r"uses: ([^@\s]+)", job)) - ACTIONS, set())

    def test_it_runs_every_check_it_defines(self):
        listed = re.search(r"^CHECKS=\((.+)\)$", self.script, flags=re.MULTILINE)
        assert listed is not None

        self.assertCountEqual(listed[1].split(), re.findall(r"^check_(\w+)\(\)", self.script, flags=re.MULTILINE))

    def test_a_file_selects_the_checks_that_read_it(self):
        parts = re.findall(r"^(?:CHECKS=.+|checks_for\(\) \{\n(?:.*\n)*?\})$", self.script, flags=re.MULTILINE)

        def checks_for(file: str) -> set[str]:
            command = ["bash", "-c", "\n".join([*parts, 'checks_for "$1"']), "check.sh", file]
            return set(subprocess.run(command, capture_output=True, text=True, check=True).stdout.split())

        for file, checks in (
            ("front/src/lib/api/orvalMutator.ts", {"contract", "tsc", "eslint", "vitest", "build"}),
            ("front/src/lib/api/transport.ts", {"tsc", "eslint", "vitest", "build"}),
            ("front/scripts/anything.sh", set()),
            ("back/test/e2e_server.py", {"ruff", "format", "mypy", "backend", "e2e"}),
            (".gitignore", {"ruff", "format"}),
        ):
            with self.subTest(file=file):
                self.assertEqual(checks_for(file), checks)
        self.assertIn("eslint", checks_for("front/scripts/anything.mjs"))


class CheckRunTest(unittest.TestCase):
    """The script in a small repository, whose one change concerns ruff, and with a ruff that does as the test says."""

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name).resolve()
        self.checkout = self.folder / "checkout"
        self.temporary = self.folder / "tmp"
        self.temporary.mkdir()
        (self.folder / "bin").mkdir()
        self.environ = {
            "PATH": f"{self.folder / 'bin'}:{os.environ['PATH']}",
            "HOME": str(self.folder),
            "TMPDIR": str(self.temporary),
        }
        self.command(self.checkout / "setup.sh", "exit 0")
        self.command(self.checkout / "check.sh", (ROOT / "check.sh").read_text())
        self.command(self.checkout / "venv/bin/ruff", "exit 0")
        for arguments in (
            ("init", "--quiet", "--initial-branch=dev"),
            ("add", "check.sh", "setup.sh"),
            ("-c", "user.name=test", "-c", "user.email=test@localhost", "commit", "--quiet", "--message=Start"),
        ):
            subprocess.run(["git", *arguments], cwd=self.checkout, env=self.environ, check=True)
        (self.checkout / ".gitignore").write_text("venv/\n")

    def command(self, file: Path, body: str) -> None:
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(body if body.startswith("#!") else f"#!/usr/bin/env bash\n{body}\n")
        file.chmod(0o755)

    def check(self, command: str = "./check.sh") -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["bash", "-c", command], cwd=self.checkout, env=self.environ, capture_output=True, text=True, timeout=60
        )

    def test_passes_when_the_checks_do(self):
        result = self.check()

        self.assertEqual(result.returncode, 0, result.stderr)
        # Named in the order they finished in.
        self.assertRegex(result.stdout, r"PASSED, BUT ONLY PARTLY CHECKED: (ruff, format|format, ruff)\.")
        self.assertEqual(list(self.temporary.iterdir()), [])

    def test_a_git_that_fails_is_no_empty_list_of_changes(self):
        git = shutil.which("git")
        for broken in ("diff --name-only", "ls-files -z --others"):
            with self.subTest(command=broken):
                self.command(self.folder / "bin/git", f'[[ "$*" != "{broken}"* ]] || exit 128\nexec {git} "$@"')

                result = self.check()

                self.assertEqual(result.returncode, 1)
                self.assertIn("FAILED: git", result.stdout)

    def test_leaves_nothing_behind_when_its_output_is_cut_off(self):
        # The formatter would go on for a minute after ruff's line met the closed pipe.
        self.command(
            self.checkout / "venv/bin/ruff",
            f'if [ "$*" = check ]; then sleep 1; else echo $$ > "{self.folder}/pid"; exec sleep 60; fi',
        )

        result = self.check("CHECK_WORKERS=2 ./check.sh | head -n 1; exit ${PIPESTATUS[0]}")

        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(list(self.temporary.iterdir()), [])
        with self.assertRaises(ProcessLookupError):
            os.kill(int((self.folder / "pid").read_text()), 0)


if __name__ == "__main__":
    unittest.main()
