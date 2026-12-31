"""Which build of the frontend this server has, said with every answer of the API (ADR 0036).

A build is named by the main script of its index.html: Vite names that by the content of all the app's code, so the name
changes with every update of the pages, and only then. An open page compares it with the script it was started by.
"""

import re
from pathlib import Path

from flask import Flask, Response, request

HEADER = "X-Raclotto-Build"
_MAIN_SCRIPT = re.compile(r'<script type="module"[^>]* src="(/assets/[^"]+)"')


def build_name(frontend_folder: Path) -> str | None:
    """None without a build, as beside Vite's development server."""
    try:
        found = _MAIN_SCRIPT.search((frontend_folder / "index.html").read_text(encoding="utf-8"))
    except OSError:
        return None
    return found[1] if found else None


def send_build(app: Flask, frontend_folder: Path) -> None:
    name = build_name(frontend_folder)
    if name is None:
        return

    def add(response: Response) -> Response:
        if request.path.startswith("/api/"):
            response.headers[HEADER] = name
        return response

    app.after_request(add)
