import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).parents[3]


class TestScriptTest(unittest.TestCase):
    """`.claude/settings.json` lets agents run it unasked with any arguments, so what it refuses matters."""

    def run_with(self, *arguments: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run([ROOT / "test.sh", *arguments], capture_output=True, text=True, timeout=60)

    def test_refuses_whatever_is_no_test_of_this_repository(self):
        fine = "back.test.unit.test_version"
        for argument in (
            "--config=/tmp/other.ts",
            "--coverage.reportsDirectory=back",
            "-u",
            "json.tool",
            "back.src.dev",
            "back/src/dev.py",
            "back/test/../src/dev.py",
            "back/test/unit/gone.py",
            "front/src/../vite.config.ts",
            "/etc/passwd",
            f"{fine}\n-h",
            "",
        ):
            with self.subTest(argument):
                result = self.run_with(fine, argument)

                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertNotIn("Ran ", result.stderr)

    def test_fails_when_the_test_does(self):
        self.assertEqual(self.run_with("back.test.unit.test_gone").returncode, 1)
        self.assertEqual(self.run_with("back/test/unit/test_version.py").returncode, 0)


if __name__ == "__main__":
    unittest.main()
