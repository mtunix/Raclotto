import tempfile
import unittest
from pathlib import Path

from flask import Response
from flask.globals import app_ctx

from back.src.driver.app import App
from back.src.driver.database import db
from back.test.support import ConfigTest

INDEX = '<div id="root"></div>'


class FrontendTest(unittest.TestCase):
    """The backend serves the frontend build; the browser router owns every path that isn't a file."""

    directory: tempfile.TemporaryDirectory[str]
    app: App

    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory()
        build = Path(cls.directory.name)
        (build / "index.html").write_text(INDEX)
        (build / "robots.txt").write_text("User-agent: *")
        (build / "static" / "js").mkdir(parents=True)
        (build / "static" / "js" / "main.1a2b.js").write_text("console.log(1)")
        (build / "assets").mkdir()
        (build / "assets" / "index-1a2b3c4d.js").write_text("console.log(2)")
        cls.app = App("raclotto-frontend-test", db, ConfigTest, frontend_folder=build)
        # App() leaves its startup context pushed; the requests below bring their own.
        app_ctx.pop()

    @classmethod
    def tearDownClass(cls):
        with cls.app.app_context():
            db.engine.dispose()
        cls.directory.cleanup()

    def get(self, path: str):
        response = self.app.test_client().get(path)
        self.addCleanup(response.close)
        return response

    def test_files_of_the_build_are_served(self):
        for path, body in (("/robots.txt", "User-agent: *"), ("/static/js/main.1a2b.js", "console.log(1)")):
            with self.subTest(path=path):
                response = self.get(path)
                self.assertEqual((response.status_code, response.text), (200, body))

    def test_browsers_keep_hashed_assets_and_ask_again_for_everything_else(self):
        kept = "public, max-age=31536000, immutable"
        for path, expected in (("/assets/index-1a2b3c4d.js", kept), ("/robots.txt", "no-cache"), ("/", "no-cache")):
            with self.subTest(path=path):
                response = self.get(path)
                self.assertEqual((response.status_code, response.headers["Cache-Control"]), (200, expected))

        missing = self.get("/assets/index-older.js")
        self.assertEqual(missing.status_code, 404)
        self.assertNotEqual(missing.headers.get("Cache-Control"), kept)

    def test_app_routes_get_the_index_so_reloads_and_invite_links_work(self):
        for path in ("/", "/login", "/register?token=abc", "/0b6f1c9e-3c1d-4f7a-9a51-2f1f0e1d7c11/history"):
            with self.subTest(path=path):
                response = self.get(path)
                self.assertEqual((response.status_code, response.text), (200, INDEX))

    def test_a_missing_asset_is_a_404_not_the_index(self):
        response = self.get("/static/js/main.old.js")

        self.assertEqual(response.status_code, 404)

    def test_unknown_api_paths_stay_json_404s(self):
        for path in ("/api", "/api/no-such-endpoint"):
            with self.subTest(path=path):
                response = self.get(path)
                self.assertEqual(response.status_code, 404)
                self.assertEqual(response.json["errors"][0]["code"], "api_error_code.endpoint_not_found")

    def test_a_page_loads_only_from_its_own_server_and_nobody_frames_it(self):
        policy = dict(part.split(" ", 1) for part in self.get("/").headers["Content-Security-Policy"].split("; "))

        self.assertEqual(
            policy,
            {
                "default-src": "'self'",
                "script-src": "'self'",
                "style-src": "'self' 'unsafe-inline'",
                "img-src": "'self' data: blob:",
                "connect-src": "'self'",
                "object-src": "'none'",
                "base-uri": "'none'",
                "form-action": "'self'",
                "frame-ancestors": "'none'",
            },
        )

    def test_every_answer_has_the_security_headers(self):
        etag = self.get("/robots.txt").headers["ETag"]
        client = self.app.test_client()
        for path, sent, status in (
            ("/", {}, 200),
            ("/assets/index-1a2b3c4d.js", {}, 200),
            ("/robots.txt", {"If-None-Match": etag}, 304),
            ("/robots.txt", {"Range": "bytes=9999-"}, 416),
            ("/assets/index-older.js", {}, 404),
            ("/api/health", {}, 200),
            ("/api/health", {"Accept": "text/html"}, 406),
            ("/api/no-such-endpoint", {}, 404),
            ("/api/auth/me", {}, 401),
        ):
            with self.subTest(path=path, status=status):
                response = client.get(path, headers=sent)
                self.addCleanup(response.close)
                self.assertEqual(response.status_code, status)
                self.assert_protected(response)
        self.assert_protected(client.post("/"))

    def test_an_answer_that_fails_on_its_way_out_has_them_too(self):
        broken = App("raclotto-broken-test", db, ConfigTest, frontend_folder=Path(self.directory.name))
        app_ctx.pop()

        def fail(_: object) -> Response:
            raise RuntimeError("on the way out")

        # Before the last one, so it runs right after it: whichever other hook fails, the headers are set by then.
        broken.after_request_funcs[None].insert(-1, fail)
        broken.config["PROPAGATE_EXCEPTIONS"] = False

        with self.assertLogs(broken.logger, "ERROR"):
            response = broken.test_client().get("/")
        self.addCleanup(response.close)

        self.assertEqual(response.status_code, 500)
        self.assert_protected(response)

    def assert_protected(self, response) -> None:
        self.assertIn("frame-ancestors 'none'", response.headers["Content-Security-Policy"])
        self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(response.headers["Referrer-Policy"], "no-referrer")
        # The profile picture is taken with the camera.
        self.assertEqual(response.headers["Permissions-Policy"], "camera=(self), microphone=(), geolocation=()")

    def test_paths_outside_the_build_are_not_served(self):
        response = self.get("/../../etc/passwd")

        self.assertNotIn("root:", response.text)


if __name__ == "__main__":
    unittest.main()
