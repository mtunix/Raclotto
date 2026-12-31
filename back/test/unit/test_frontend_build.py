import tempfile
import unittest
from pathlib import Path

from flask import Flask

from back.src.driver.frontend_build import HEADER, send_build

INDEX = """<link rel="stylesheet" crossorigin href="/assets/index-Old.css">
<script type="module" crossorigin src="/assets/index-Dj9ceB8h.js"></script>"""


class TestFrontendBuild(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)

    def client(self):
        app = Flask(__name__)
        app.add_url_rule("/api/things", view_func=lambda: "things")
        app.add_url_rule("/history", view_func=lambda: "page", endpoint="history")
        send_build(app, self.folder)
        return app.test_client()

    def test_names_the_main_script_with_every_answer_of_the_api(self):
        (self.folder / "index.html").write_text(INDEX)
        client = self.client()

        self.assertEqual(client.get("/api/things").headers[HEADER], "/assets/index-Dj9ceB8h.js")
        self.assertEqual(client.get("/api/nothing").headers[HEADER], "/assets/index-Dj9ceB8h.js")
        self.assertNotIn(HEADER, client.get("/history").headers)

    def test_says_nothing_without_a_build(self):
        self.assertNotIn(HEADER, self.client().get("/api/things").headers)

        # As Vite's development server takes it.
        (self.folder / "index.html").write_text('<script type="module" src="/src/main.ts"></script>')
        self.assertNotIn(HEADER, self.client().get("/api/things").headers)
