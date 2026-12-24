"""The backend suite over several processes, checked as CI checks it: SQLAlchemy warnings are errors, and the
coverage of all processes together must reach `fail_under`.

    venv/bin/python -m back.test.parallel --workers 3

Every worker discovers the whole suite, as `unittest discover -s back/test -t .` does, and runs the modules no other
worker has claimed yet: the claim is a file only one of them can create. The number of tests run is compared with the
number discovered, so none goes missing.
"""

import argparse
import io
import os
import subprocess
import sys
import tempfile
import time
import unittest
from collections import defaultdict
from collections.abc import Iterator
from pathlib import Path

from back.test import _SAWarningsFail

COVERAGE = (sys.executable, "-m", "coverage")


def _cases(suite: unittest.TestSuite) -> Iterator[unittest.TestCase]:
    for test in suite:
        if isinstance(test, unittest.TestSuite):
            yield from _cases(test)
        else:
            yield test


def run_share(folder: Path) -> bool:
    """Run every module not claimed in ``folder`` yet, and leave the numbers of tests run and discovered there."""
    modules: dict[str, list[unittest.TestCase]] = defaultdict(list)
    for case in _cases(unittest.defaultTestLoader.discover("back/test", top_level_dir=".")):
        modules[type(case).__module__].append(case)
    ran, passed = 0, True
    # The big ones first, so that no worker is left with one at the end.
    for name, cases in sorted(modules.items(), key=lambda item: -len(item[1])):
        try:
            (folder / f"{name}.claim").touch(exist_ok=False)
        except FileExistsError:
            continue
        output = io.StringIO()
        # The suite's own load_tests would do this, but it covers only a run of all of it.
        result = unittest.TextTestRunner(output).run(_SAWarningsFail([unittest.TestSuite(cases)]))
        ran += result.testsRun
        if not result.wasSuccessful():
            passed = False
            (folder / f"{name}.failed").write_text(f"{name}:\n{output.getvalue()}")
    (folder / f"{os.getpid()}.ran").write_text(f"{ran} {sum(map(len, modules.values()))}")
    return passed


def run_all(workers: int, folder: Path) -> bool:
    started = time.monotonic()
    # Outside the checkout, so that runs in it at the same time don't combine each other's data.
    environ = {**os.environ, "COVERAGE_FILE": str(folder / "coverage")}
    share = [*COVERAGE, "run", "--parallel-mode", "-m", "back.test.parallel", "--share", str(folder)]
    logs = [folder / f"{number}.log" for number in range(workers)]
    processes = []
    for log in logs:
        with log.open("w") as file:
            processes.append(subprocess.Popen(share, env=environ, stdout=file, stderr=subprocess.STDOUT))
    exit_codes = [process.wait() for process in processes]
    # What the tests logged, then what failed: whoever reads only the end finds that.
    for output in (*logs, *sorted(folder.glob("*.failed"))):
        print(output.read_text(), end="", flush=True)

    counts = [tuple(map(int, file.read_text().split())) for file in folder.glob("*.ran")]
    ran, discovered = sum(count[0] for count in counts), max((count[1] for count in counts), default=0)
    print(f"Ran {ran} of {discovered} tests in {time.monotonic() - started:.0f}s with {workers} workers", flush=True)
    if any(exit_codes) or not 0 < ran == discovered:
        return False
    subprocess.run([*COVERAGE, "combine", "--quiet"], env=environ, check=True)
    return subprocess.run([*COVERAGE, "report"], env=environ).returncode == 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Run the backend suite over several processes, with coverage.")
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--share", type=Path, help=argparse.SUPPRESS)
    options = parser.parse_args()
    if options.share:
        return 0 if run_share(options.share) else 1
    with tempfile.TemporaryDirectory(prefix="raclotto-tests-") as folder:
        return 0 if run_all(max(options.workers, 1), Path(folder)) else 1


if __name__ == "__main__":
    sys.exit(main())
