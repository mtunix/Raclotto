import logging
from io import TextIOWrapper
from pathlib import Path

from flask import Config, Flask, Response, jsonify, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from werkzeug.exceptions import NotFound

from back.src.api.base_api import ApiError, ApiErrorCode, BaseApi, init_api_rules, serialize_error
from back.src.api.registry import APIS
from back.src.driver.clock import use_timezone
from back.src.driver.migrations import migrate
from back.src.driver.seeding import seed_admin, seed_defaults
from back.src.dto.profile_picture import PICTURES_PATH
from back.src.interactor.profile_pictures import ProfilePictures


class _LazyFileHandler(logging.FileHandler):
    """Creates the file, and its folder, only when the first record is written."""

    def __init__(self, filename: Path) -> None:
        super().__init__(filename, delay=True)

    def _open(self) -> TextIOWrapper:
        Path(self.baseFilename).parent.mkdir(parents=True, exist_ok=True)
        return super()._open()


# For what never changes at its address: a year, without asking again.
KEEP = "max-age=31536000, immutable"


class App(Flask):
    def __init__(
        self,
        name: str,
        db: SQLAlchemy,
        config: type[Config],
        apis: list[type[BaseApi]] | None = None,
        frontend_folder: Path | None = None,
    ) -> None:
        # No Flask static route: it would answer every path before `serve` can fall back to index.html.
        super().__init__(name, static_folder=None)
        self.frontend_folder = Path(self.root_path) / "static" if frontend_folder is None else frontend_folder
        self.apis = APIS if apis is None else apis
        self.db = db
        self.config.from_object(config)
        use_timezone(self.config["TIMEZONE"])
        self.db.init_app(self)

        with self.app_context() as app_context:
            migrate(self.db)
            seed_defaults()
            seed_admin(self.config.get("ADMIN_PASSWORD"))
            # The context stays pushed; a transaction left open in it would keep the database locked.
            self.db.session.remove()
            app_context.push()

        self.init_mikado_api()
        self.add_url_rule(rule=f"{PICTURES_PATH}/<key>", view_func=self.serve_picture, methods=["GET"])
        self.add_url_rule(rule="/", defaults={"path": ""}, view_func=self.serve, methods=["GET"])
        self.add_url_rule(rule="/<path:path>", view_func=self.serve, methods=["GET"])

        self.init_logging()

        self.register_error_handler(ApiError, self.invalid_api_usage)
        self.register_error_handler(404, self.page_not_found)

    def serve(self, path: str) -> Response:
        """A file of the frontend build, else its index.html, so the browser router gets `/login`, `/<session>`, …"""
        if path == "api" or path.startswith("api/"):
            raise NotFound()
        if path and (self.frontend_folder / path).is_file():
            response = send_from_directory(self.frontend_folder, path)
            if path.startswith("assets/"):
                # Vite names these by their content, so a changed file has another path.
                response.headers["Cache-Control"] = f"public, {KEEP}"
            return response
        if "." in path.rsplit("/", 1)[-1]:
            # A missing asset, e.g. a chunk of an older build: the index in its place would hide that.
            raise NotFound()
        return send_from_directory(self.frontend_folder, "index.html")

    def serve_picture(self, key: str) -> Response:
        """A profile picture. Outside the typed endpoints: an <img> sends no token and takes no JSON."""
        picture = ProfilePictures().file(key)
        # Gives up the database's lock (ADR 0007) before the picture is sent.
        self.db.session.rollback()
        if picture is None:
            raise NotFound()
        response = Response(picture.content, mimetype=picture.mime_type)
        # A changed picture gets a new address.
        response.headers["Cache-Control"] = f"private, {KEEP}"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    def log_on_error(self, response: Response) -> Response:
        if 400 <= response.status_code < 500:
            if response.json:
                self.logger.info(response.json)
            else:
                self.logger.info(response.status)
        elif 500 <= response.status_code < 600:
            self.logger.error(response.json)
        return response

    def init_mikado_api(self) -> None:
        api_rules = init_api_rules(self.apis, self.db.session)
        self.register_blueprint(api_rules)

    def init_logging(self) -> None:
        log_file = self.config.get("LOG_FILE")
        if log_file:
            log_format_str = "%(asctime)s - %(levelname)s - p%(process)s - %(pathname)s:%(lineno)d - %(message)s"
            file_handler = _LazyFileHandler(Path(self.instance_path) / log_file)
            file_handler.setFormatter(logging.Formatter(log_format_str, "%d.%m.%y %H:%M:%S"))
            self.logger.addHandler(file_handler)

        self.logger.setLevel(logging.DEBUG)
        self.after_request(self.log_on_error)

    @staticmethod
    def page_not_found(_: object) -> tuple[Response, int]:
        code = ApiErrorCode.endpoint_not_found
        error = ApiError(
            code,
            status=404,
            title="Not Found",
            detail="The requested endpoint does not exist",
        )
        return jsonify(serialize_error(error)), 404

    def invalid_api_usage(self, e: ApiError) -> tuple[Response, int]:
        return jsonify(serialize_error(e)), e.status
