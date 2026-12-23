"""Test-only endpoints exercising what no production endpoint declares yet."""

from contextlib import suppress
from enum import Enum

from sqlalchemy import text

from back.src.api.base_api import ApiError, ApiErrorCode, BaseApi, ErrorMap, ErrorSpec
from back.src.auth.middleware import require_auth
from back.src.driver.database import db
from back.src.dto.base import RequestDto, ResponseDto
from back.src.entity.raclotto_session import RaclottoSession


class ProbeQuery(RequestDto):
    limit: int = 10
    tags: list[str] = []


class ProbeBody(RequestDto):
    name: str
    count: int


class ProbeKey(RequestDto):
    key: str


class ProbeDto(ResponseDto):
    name: str
    count: int
    limit: int
    tags: list[str]


class ProbeError(Exception):
    class Kind(Enum):
        MISSING = "missing"
        BROKEN = "broken"
        UNMAPPED = "unmapped"

    def __init__(self, kind: Kind, index: int = 0):
        super().__init__(f"{kind.value} at {index}")
        self.kind = kind
        self.index = index


class ProbeRefusal(Exception):
    pass


class NarrowProbeRefusal(ProbeRefusal):
    pass


PROBE_ERRORS: ErrorMap = {
    ProbeError.Kind.MISSING: ErrorSpec(ApiErrorCode.resource_not_found, 404, "Missing", pointer="/items/{index}/id"),
    ProbeError.Kind.BROKEN: ErrorSpec(ApiErrorCode.internal_error, 500, "Broken", "Try again"),
    ProbeRefusal: ErrorSpec(ApiErrorCode.forbidden, 403, "Refused"),
}


class ProbeApi(BaseApi):
    url_prefix = "/probe"

    @BaseApi.endpoint("/echo", ["POST"], query=ProbeQuery, body=ProbeBody, response=ProbeDto, status=201)
    def echo(self, query: ProbeQuery, body: ProbeBody) -> ProbeDto:
        """Echo the body and query."""
        return ProbeDto(name=body.name, count=body.count, limit=query.limit, tags=query.tags)

    @BaseApi.endpoint("/secure", ["POST"], body=ProbeBody, response=ProbeDto)
    @require_auth
    def secure_echo(self, body: ProbeBody) -> ProbeDto:
        return ProbeDto(name=body.name, count=body.count, limit=0, tags=[])

    @BaseApi.endpoint("/untyped-result", ["GET"], response=ProbeDto)
    def untyped_result(self):
        return {"name": "x", "count": 1, "limit": 0, "tags": []}

    @BaseApi.endpoint("/crash", ["GET"], response=ProbeDto)
    def crash(self) -> ProbeDto:
        raise RuntimeError("secret internals")

    @BaseApi.endpoint("/<int:probe_id>", ["DELETE"], status=204)
    def delete_probe(self, probe_id: int) -> None:
        return None

    @BaseApi.endpoint("/sessions", ["POST"], body=ProbeKey, response=ProbeDto)
    def write(self, body: ProbeKey) -> ProbeDto:
        _add_session(body.key)
        return ProbeDto(name=body.key, count=1, limit=0, tags=[])

    @BaseApi.endpoint("/sessions/failing", ["POST"], body=ProbeKey, status=204, errors=(409,))
    def write_then_fail(self, body: ProbeKey) -> None:
        _add_session(body.key)
        raise ApiError(ApiErrorCode.conflict, status=409, title="Conflict")

    @BaseApi.endpoint("/raise/<string:kind>", ["POST"], status=204, raises=PROBE_ERRORS)
    def raise_mapped(self, kind: str) -> None:
        if kind == "refused":
            raise NarrowProbeRefusal("Not you")
        raise ProbeError(ProbeError.Kind(kind), index=2)

    @BaseApi.endpoint("/sessions", ["GET"], query=ProbeKey, response=ProbeDto)
    def write_on_read(self, query: ProbeKey) -> ProbeDto:
        _add_session(query.key)
        return ProbeDto(name=query.key, count=1, limit=0, tags=[])

    @BaseApi.endpoint("/reads/<string:kind>", ["GET"], status=204)
    def read_and(self, kind: str) -> None:
        """What a GET may do (`cte_read`) or not, as a statement or left in the session."""
        stored = db.session.query(RaclottoSession).first()
        match kind:
            case "cte_read":
                db.session.execute(
                    text("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n LIMIT 3) SELECT i FROM n")
                )
            case "cte_write":
                db.session.execute(
                    text("WITH n AS (SELECT 'x' AS name) UPDATE session SET name = (SELECT name FROM n)")
                )
            case "swallowed_write":
                with suppress(Exception):
                    db.session.execute(text("INSERT INTO session (key) VALUES (NULL)"))
            case "add":
                db.session.add(RaclottoSession(key="added", name="added"))
            case "change":
                assert stored is not None
                stored.name = "changed"
            case "same_value":
                assert stored is not None
                stored.name = str(stored.name)
            case "delete":
                db.session.delete(stored)


def _add_session(key: str) -> None:
    db.session.add(RaclottoSession(key=key, name=key))
    db.session.flush()
