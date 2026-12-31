from __future__ import annotations

import logging
import types
import uuid
from collections.abc import Callable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date
from enum import Enum, EnumType
from functools import wraps
from http import HTTPStatus
from typing import (
    Any,
    ClassVar,
    NamedTuple,
    TypeVar,
    Union,
    get_args,
    get_origin,
)

from flask import Blueprint, Response, current_app, jsonify, request
from flask import typing as ft
from flask.views import View
from pydantic import BaseModel, TypeAdapter, ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import scoped_session
from werkzeug.datastructures import MultiDict
from werkzeug.exceptions import RequestEntityTooLarge

from ..driver.database import begin_reading, db
from ..driver.revision import revision
from ..dto.base import ApiErrorCode as ApiErrorCode  # routes raise ApiError with it from here
from ..interactor.sessions import ClosedSessionError
from .naming import un_camel_case

ERROR_FIELDS = ("id_", "status", "code", "title", "detail", "source", "refused")


class ApiError(Exception):
    def __init__(
        self,
        code: ApiErrorCode,
        id_: uuid.UUID | None = None,
        status: int = 400,
        title: str | None = None,
        detail: str | None = None,
        source: dict[str, str] | None = None,
        refused: dict[str, list[str]] | None = None,
    ):
        super().__init__()
        self.code = code
        self.id_ = id_ if id_ is not None else uuid.uuid4()
        self.status = status
        self.title = title
        self.detail = detail
        self.source = source
        self.refused = refused

    def to_dict(self) -> dict[str, Any]:
        return {key: getattr(self, key) for key in ERROR_FIELDS}

    def to_dicts(self) -> list[dict[str, Any]]:
        """The entries of the response's `errors` list."""
        return [self.to_dict()]


def not_found(resource: str, detail: str | None = None) -> ApiError:
    """The 404 for a record that does not exist; ``resource`` names it as a title would ("Session")."""
    return ApiError(
        ApiErrorCode.resource_not_found,
        status=404,
        title=f"{resource} not found",
        detail=detail or f"The specified {resource.lower()} does not exist",
    )


def found[T](record: T | None, resource: str) -> T:
    """The record, or the 404 for ``resource`` when there is none."""
    if record is None:
        raise not_found(resource)
    return record


class ErrorSpec(NamedTuple):
    """How an endpoint reports one of its module's errors; a ``detail`` here replaces the module's message.

    ``pointer`` names the request field at fault, filled in from the error's attributes ("/body/items/{index}/id").
    An error with ``refused`` ingredients (``RollError``) answers with their names.
    """

    code: ApiErrorCode
    status: int
    title: str
    detail: str | None = None
    pointer: str | None = None

    def of(self, raised: Exception) -> ApiError:
        source = {"pointer": self.pointer.format_map(vars(raised))} if self.pointer is not None else None
        detail = self.detail or str(raised) or None
        refused = getattr(raised, "refused", None)
        return ApiError(
            self.code,
            status=self.status,
            title=self.title,
            detail=detail,
            source=source,
            refused=vars(refused) if refused is not None else None,
        )


# A module error class, or one kind of a module error with kinds (a nested `Kind` enum), and how it answers.
ErrorMap = Mapping[type[Exception] | Enum, ErrorSpec]
# Lets a route pass a map of one key type (dict[RollError.Kind, ErrorSpec]) where ErrorMap is invariant.
ErrorKey = TypeVar("ErrorKey", bound=type[Exception] | Enum)


class ApiValidationError(ApiError):
    """A 400 carrying one error per invalid request field."""

    def __init__(self, errors: list[ApiError]):
        super().__init__(ApiErrorCode.incorrect_parameters, status=400, title="Invalid request")
        self.errors = errors

    def to_dicts(self) -> list[dict[str, Any]]:
        return [error.to_dict() for error in self.errors]


def serialize_error(error: ApiError) -> dict[str, list[dict[str, Any]]]:
    return {"errors": error.to_dicts()}


JSON_MIMETYPE = "application/json"

# An auth decorator sets this on its wrapper to the check it runs, so endpoints can run the
# check on its own and the OpenAPI export can see the endpoint needs a token.
AUTH_GUARD = "auth_guard"
TYPED_MARKER = "_typed_endpoint"

Handler = TypeVar("Handler", bound=Callable[..., Any])


@dataclass(frozen=True)
class TypedEndpoint:
    """What an endpoint declares: request DTOs, the response DTO, its status, its module errors and error statuses."""

    query: type[BaseModel] | None
    body: type[BaseModel] | None
    response: Any
    status: int
    operation_id: str | None
    # The error statuses the handler raises itself and those `raises` maps to; 400 for invalid
    # DTOs and 401 for a missing token are implied by `query`/`body` and the auth guard.
    errors: tuple[int, ...] = ()
    raises: ErrorMap = field(default_factory=dict, compare=False)
    adapter: TypeAdapter[Any] | None = field(default=None, compare=False, repr=False)
    revalidated: bool = False

    @classmethod
    def declare(
        cls,
        methods: list[str],
        query: type[BaseModel] | None,
        body: type[BaseModel] | None,
        response: Any,
        status: int,
        operation_id: str | None,
        errors: Sequence[int] = (),
        raises: Mapping[ErrorKey, ErrorSpec] | None = None,
        revalidated: bool = False,
    ) -> TypedEndpoint:
        if len(methods) != 1:
            raise ValueError(f"an endpoint serves exactly one method, got {methods}")
        if (response is None) != (status == 204):
            raise ValueError("an endpoint declares either response= or status=204")
        if body is not None and methods[0].upper() == "GET":
            raise ValueError("a GET endpoint takes no body")
        if revalidated and methods[0].upper() != "GET":
            raise ValueError("only a GET endpoint can be revalidated")
        for dto in (query, body):
            if dto is not None and not _is_model(dto):
                raise TypeError(f"query= and body= take a DTO class, got {dto!r}")
        if response is not None:
            item = get_args(response)[0] if get_origin(response) is list else response
            if not _is_model(item):
                raise TypeError(f"response= takes a DTO class or list[DTO], got {response!r}")
        for error in errors:
            if not (isinstance(error, int) and error in _ERROR_STATUSES):
                raise ValueError(f"errors= takes HTTP error statuses (4xx, 5xx), got {error!r}")
        if len(set(errors)) != len(errors):
            raise ValueError(f"errors= lists a status twice: {list(errors)}")
        mapped: ErrorMap = dict((raises or {}).items())
        for raised, spec in mapped.items():
            _check_mapped(raised, spec)
        statuses = tuple(sorted({*errors, *(spec.status for spec in mapped.values())}))
        adapter = TypeAdapter(response) if response is not None else None
        return cls(query, body, response, status, operation_id, statuses, mapped, adapter, revalidated)

    @property
    def response_model(self) -> type[BaseModel] | None:
        """The DTO class behind `response`, unwrapping `list[...]`."""
        model: type[BaseModel] | None = (
            get_args(self.response)[0] if get_origin(self.response) is list else self.response
        )
        return model

    def translate(self, raised: Exception) -> ApiError | None:
        """The answer `raises` maps ``raised`` to: by its kind if it has one, else by its class; None if unmapped."""
        kind = getattr(raised, "kind", None)
        if isinstance(kind, Enum):
            spec = self.raises.get(kind)
        else:
            spec = next((self.raises[c] for c in type(raised).__mro__ if c in self.raises), None)
        return spec.of(raised) if spec is not None else None

    def check_media_types(self) -> None:
        """Raises ApiError 415 for a body that isn't JSON and 406 when JSON isn't acceptable."""
        if self.body is not None and request.mimetype != JSON_MIMETYPE:
            raise ApiError(
                ApiErrorCode.incorrect_header,
                status=415,
                title="Unsupported Media Type",
                detail="Content-Type must be application/json",
            )
        # A missing Accept header accepts anything.
        if request.headers.get("Accept") and request.accept_mimetypes.best_match([JSON_MIMETYPE]) is None:
            raise ApiError(
                ApiErrorCode.incorrect_header,
                status=406,
                title="Not Acceptable",
                detail="Accept header must allow application/json",
            )

    def parse_request(self) -> dict[str, BaseModel]:
        """The `query=` / `body=` kwargs for the handler; raises ApiValidationError, or ApiError 413 (`_body`)."""
        parsed: dict[str, BaseModel] = {}
        issues: list[ApiError] = []
        if self.query is not None:
            try:
                parsed["query"] = self.query.model_validate(_query_input(self.query, request.args))
            except ValidationError as e:
                issues += _validation_issues(e, "query", "Invalid query parameter")
        if self.body is not None:
            try:
                parsed["body"] = self.body.model_validate_json(_body())
            except ValidationError as e:
                issues += _validation_issues(e, "body", "Invalid request body")
        if issues:
            raise ApiValidationError(issues)
        return parsed

    def render(self, result: Any, handler: Callable[..., Any]) -> Response:
        if self.status == 204:
            if result is not None:
                raise TypeError(f"{handler.__qualname__} declares status=204 but returned {type(result).__name__}")
            response = current_app.response_class(status=204)
            del response.headers["Content-Type"]
            return response
        if not _matches(result, self.response):
            raise TypeError(
                f"{handler.__qualname__} declares response={_type_name(self.response)} "
                f"but returned {type(result).__name__}"
            )
        assert self.adapter is not None  # declare() builds one for every response=
        payload = self.adapter.dump_python(result, mode="json", by_alias=True)
        response = jsonify(payload)
        response.status_code = self.status
        return response


_ERROR_STATUSES = {status.value for status in HTTPStatus if status.value >= 400}


def _check_mapped(raised: object, spec: object) -> None:
    if isinstance(raised, type) and issubclass(raised, Exception):
        if isinstance(getattr(raised, "Kind", None), EnumType):
            # A class-wide answer would also answer for kinds added later.
            raise ValueError(f"raises= maps each kind of {raised.__name__} it can raise, not the class")
    elif not isinstance(raised, Enum):
        raise TypeError(f"raises= maps exception classes or kinds (Enum members), got {raised!r}")
    if not (isinstance(spec, ErrorSpec) and spec.status in _ERROR_STATUSES):
        raise ValueError(f"raises= maps {raised!r} to an ErrorSpec with an error status, got {spec!r}")


def typed_endpoint(func: Callable[..., Any]) -> TypedEndpoint:
    typed: TypedEndpoint = getattr(func, TYPED_MARKER)
    return typed


def _is_model(value: Any) -> bool:
    return isinstance(value, type) and issubclass(value, BaseModel)


def _matches(value: Any, declared: Any) -> bool:
    if get_origin(declared) is list:
        item = get_args(declared)[0]
        return isinstance(value, list) and all(isinstance(v, item) for v in value)
    return isinstance(value, declared)


def _type_name(declared: Any) -> str:
    if get_origin(declared) is list:
        return f"list[{get_args(declared)[0].__name__}]"
    name: str = declared.__name__
    return name


def _accepts_many(annotation: Any) -> bool:
    origin = get_origin(annotation)
    if origin in (list, set, frozenset, tuple):
        return True
    if origin in (Union, types.UnionType):
        return any(_accepts_many(arg) for arg in get_args(annotation))
    return False


def _query_input(model: type[BaseModel], args: MultiDict[str, str]) -> dict[str, Any]:
    """Query args as a dict, keeping repeated values only for fields that take a collection."""
    fields = {field.alias or name: field for name, field in model.model_fields.items()}
    result: dict[str, Any] = {}
    for key in args:
        field = fields.get(key)
        values = args.getlist(key)
        result[key] = values if field is not None and _accepts_many(field.annotation) else values[0]
    return result


def _body() -> bytes:
    """The request body; raises ApiError 413 past `MAX_CONTENT_LENGTH`, whether or not it has a Content-Length."""
    try:
        data = request.get_data()
        if request.content_length is None and len(data) == request.max_content_length:
            # Werkzeug cuts a body without Content-Length off at the limit; reading on refuses it.
            request.stream.read(1)
        return data
    except RequestEntityTooLarge as e:
        raise ApiError(
            ApiErrorCode.request_too_large,
            status=413,
            title="Content Too Large",
            detail=f"The request body may be at most {request.max_content_length} bytes",
        ) from e


def _json_pointer(location: str, loc: tuple[int | str, ...]) -> str:
    parts = [location] + [str(part).replace("~", "~0").replace("/", "~1") for part in loc]
    return "/" + "/".join(parts)


def _validation_issues(error: ValidationError, location: str, title: str) -> list[ApiError]:
    return [
        ApiError(
            ApiErrorCode.incorrect_parameters,
            status=400,
            title=title,
            detail=issue["msg"],
            source={"pointer": _json_pointer(location, issue["loc"])},
        )
        for issue in error.errors(include_url=False)
    ]


def knows_cheers() -> bool:
    """Whether the page asking can show a greeting; one of 2026.01a, left open over the update, crashes on it."""
    return "cheer" in request.headers.get("X-Raclotto-Knows", "")


def _state_tag(authenticate: Callable[[], Any]) -> str:
    """Names all a `revalidated` answer depends on besides its address: the database, who asks and the day."""
    # Before they are read: that query fixes the state the answer shows, and a commit may follow it.
    state = revision.current()
    asking = authenticate()
    # A user and a display can have the same id, and one browser keeps the answers to both.
    return f"{state}-{type(asking).__name__}-{asking.id}-{date.today().isoformat()}-{knows_cheers():d}"


def _tagged(response: Response, tag: str) -> Response:
    response.set_etag(tag, weak=True)
    response.headers["Cache-Control"] = "private, no-cache"
    return response


def _routed_endpoint() -> Callable[..., Any]:
    """The registered endpoint function the current request was routed to."""
    assert request.endpoint is not None
    blueprint_name, endpoint = request.endpoint.split(".")[-2:]
    return BaseApi.endpoints[f"{blueprint_name}.{endpoint}"]


def one_transaction[**P, R](session: scoped_session[Any], commit: bool) -> Callable[[Callable[P, R]], Callable[P, R]]:
    """The request's transaction: committed once the response is rendered, rolled back if anything raises.

    With ``commit=False`` (GET, HEAD) it only reads: it doesn't wait for a write, and ends with a rollback too.
    """

    def decorator(func: Callable[P, R]) -> Callable[P, R]:
        @wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            try:
                if not commit:
                    begin_reading()
                result = func(*args, **kwargs)
                if commit:
                    session.commit()
                else:
                    session.rollback()
                return result
            except BaseException:
                session.rollback()
                raise

        return wrapper

    return decorator


def catch_integrity_errors[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    """Answer 409 when a write breaks a database constraint (a taken name, a duplicate)."""

    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        try:
            return func(*args, **kwargs)
        except IntegrityError as e:
            error = ApiError(
                ApiErrorCode.conflict,
                status=409,
                title="Conflict",
                detail="The change conflicts with existing data",
            )
            # The database's message names tables and values; only the log gets it.
            logging.warning("Integrity error %s: %s", error.id_, e)
            raise error from e

    return wrapper


def catch_closed_sessions[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    """Answer 409 when a change reaches a closed session; declare 409 in the endpoint's `errors=`."""

    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        try:
            return func(*args, **kwargs)
        except ClosedSessionError as e:
            raise ApiError(ApiErrorCode.session_closed, status=409, title="Session closed", detail=str(e)) from e

    return wrapper


def catch_processing_exceptions[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    """Decorator to catch processing exceptions."""

    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        try:
            return func(*args, **kwargs)
        except ApiError:
            raise
        except Exception as e:
            # The exception may carry SQL, file paths or secrets; the client gets the id to quote.
            error = ApiError(
                ApiErrorCode.internal_error,
                status=500,
                title="Internal Server Error",
                detail="An unexpected error occurred",
            )
            logging.error("Unexpected error %s: %s", error.id_, e, exc_info=True)
            raise error from e

    return wrapper


class BaseApi(View):
    """Routes requests to the endpoints its subclasses declare with `BaseApi.endpoint`."""

    init_every_request = False

    method_marker = "_method"
    route_marker = "_route"
    endpoints: ClassVar[dict[str, Callable[..., Any]]] = {}

    url_prefix = ""
    blueprint_name = ""

    logger = logging.getLogger("api.api_rules")
    session: scoped_session[Any] = db.session

    def dispatch_request(self, **kwargs: Any) -> ft.ResponseReturnValue:
        endpoint = self.get_endpoint()
        meth = self.typed_wrapper(endpoint, typed_endpoint(endpoint))
        # Flask answers HEAD with the GET endpoint.
        meth = one_transaction(self.session, commit=request.method not in ("GET", "HEAD"))(meth)
        meth = catch_integrity_errors(meth)
        meth = catch_closed_sessions(meth)
        meth = catch_processing_exceptions(meth)

        return meth(self, **kwargs)

    @staticmethod
    def typed_wrapper(func: Callable[..., Any], typed: TypedEndpoint) -> Callable[..., Response]:
        """Validates the request into DTOs, calls the handler and renders its DTO as plain JSON."""

        @wraps(func)
        def new_func(api: BaseApi, **kwargs: Any) -> Response:
            typed.check_media_types()
            try:
                dtos = typed.parse_request()
            except ApiError:
                # A request without valid credentials gets 401, not a report on its body.
                guard = getattr(func, AUTH_GUARD, None)
                if guard is not None:
                    guard()
                raise
            tag = _state_tag(getattr(func, AUTH_GUARD)) if typed.revalidated else None
            # `as_set` leaves `*` out: it would match an address nothing was ever answered at.
            if tag is not None and tag in request.if_none_match.as_set(include_weak=True):
                return _tagged(current_app.response_class(status=HTTPStatus.NOT_MODIFIED), tag)
            try:
                result = func(api, **kwargs, **dtos)
            except Exception as e:
                error = typed.translate(e)
                if error is None:
                    # Unmapped, it is an unexpected error: a logged 500.
                    raise
                if error.status == HTTPStatus.INTERNAL_SERVER_ERROR:
                    logging.error("%s %s: %s", error.title, error.id_, e)
                raise error from e
            response = typed.render(result, func)
            return _tagged(response, tag) if tag is not None else response

        return new_func

    @classmethod
    def get_blueprint(cls) -> Blueprint:
        """Create and return a Flask Blueprint for this API."""
        blueprint_name = un_camel_case(cls.__name__)
        api = Blueprint(blueprint_name, __name__, url_prefix=cls.url_prefix)
        view = cls.as_view(blueprint_name)

        for e in cls.get_api_endpoints():
            route = getattr(e, cls.route_marker)
            methods = getattr(e, cls.method_marker)
            api.add_url_rule(route, endpoint=e.__name__, view_func=view, methods=methods)
            cls.endpoints[f"{blueprint_name}.{e.__name__}"] = e

        return api

    def get_endpoint(self) -> Callable[..., Any]:
        """Get the endpoint function from request."""
        return _routed_endpoint()

    @classmethod
    def get_api_endpoints(cls) -> Iterator[Callable[..., Any]]:
        """Yields all methods of cls which have the route_marker attribute."""
        for func in dir(cls):
            f = getattr(cls, func)
            if callable(f) and hasattr(f, cls.route_marker):
                yield f

    @classmethod
    def endpoint(
        cls,
        route: str,
        methods: list[str],
        *,
        query: type[BaseModel] | None = None,
        body: type[BaseModel] | None = None,
        response: Any = None,
        status: int = 200,
        operation_id: str | None = None,
        errors: Sequence[int] = (),
        raises: Mapping[ErrorKey, ErrorSpec] | None = None,
        revalidated: bool = False,
    ) -> Callable[[Handler], Handler]:
        """Decorator to mark a method as endpoint; it must declare `response=` or `status=204`.

        The handler gets `query=`/`body=` as validated DTOs, returns the response DTO and appears
        in the OpenAPI spec. `raises=` maps the module errors it lets through to their answers,
        each kind of an error with kinds; `errors=` lists the error statuses it raises as `ApiError`
        itself (404 from `found`, 403 from `guarded`, 409 for a closed session, ...).

        `revalidated=True`, for a GET behind an auth guard that is polled, promises that the answer
        depends only on the address, the database, who asks and the day. A client that holds
        the current one gets a 304, and the handler doesn't run (ADR 0013).
        """
        typed = TypedEndpoint.declare(methods, query, body, response, status, operation_id, errors, raises, revalidated)

        def wrapper(func: Handler) -> Handler:
            if revalidated and not hasattr(func, AUTH_GUARD):
                raise TypeError(f"{func.__qualname__} is revalidated for whoever asks, so it needs @require_auth")
            setattr(func, cls.route_marker, route)
            setattr(func, cls.method_marker, methods)
            setattr(func, TYPED_MARKER, typed)
            return func

        return wrapper


def init_api_rules(apis: Sequence[type[BaseApi]], session: scoped_session[Any]) -> Blueprint:
    BaseApi.session = session

    api_rules = Blueprint("api_rules", __name__, url_prefix="/api")
    for api in apis:
        api_rules.register_blueprint(api.get_blueprint())

    return api_rules
