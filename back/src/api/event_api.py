from back.src.api.base_api import BaseApi, found, knows_cheers, not_found
from back.src.api.guard import guarded, permissions
from back.src.auth.middleware import get_current_display, get_current_user, require_auth, require_auth_or_display
from back.src.dto.event import (
    EventConfigDto,
    EventDto,
    EventTypeDto,
    IngredientOfTheHourDto,
    PartyQuery,
    SaveEventConfigBody,
    SavePartyEventConfigBody,
    UpdateEventConfigBody,
)
from back.src.dto.session import SessionFilterQuery, SessionKeyQuery
from back.src.entity.event_config import EventConfig
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.diet import Diet
from back.src.interactor.events import Events
from back.src.interactor.ingredient_of_the_hour import IngredientOfTheHour
from back.src.repository.base_repository import BaseRepository
from back.src.repository.event_config_repository import EventConfigRepository
from back.src.repository.session_repository import SessionRepository


class EventApi(BaseApi):
    """Whoever manages a session changes its event configs, whoever manages all sessions of a party the party's.

    The global ones are an admin's.
    """

    url_prefix = "/events"

    def __init__(self) -> None:
        super().__init__()
        self.events = Events()
        self.session_repository = SessionRepository()
        self.config_repository = EventConfigRepository()
        self.party_repository = BaseRepository(Party)

    def _session(self, session_key: str) -> RaclottoSession:
        return found(self.session_repository.by_key(session_key), "Session")

    def _party(self, party_id: int) -> Party:
        return found(self.party_repository.by_id(party_id), "Party")

    def _configurable(self, config: EventConfig) -> None:
        with guarded():
            if config.party is not None:
                permissions().manage_party(config.party)
            elif config.session is not None:
                permissions().manage_session(config.session)
            else:
                permissions().change_global()

    @BaseApi.endpoint(
        "",
        ["GET"],
        query=SessionKeyQuery,
        response=list[EventDto],
        operation_id="listEvents",
        errors=(404,),
        revalidated=True,
    )
    @require_auth
    def get_events(self, query: SessionKeyQuery) -> list[EventDto]:
        """List a session's events the signed-in user has not dismissed, newest first."""
        events = self.events.pending(self._session(query.session_key), get_current_user())
        return [EventDto.of(event) for event in events if event.event_type != "cheer" or knows_cheers()]

    @BaseApi.endpoint(
        "/ingredient-of-the-hour",
        ["GET"],
        query=SessionKeyQuery,
        response=IngredientOfTheHourDto,
        operation_id="getIngredientOfTheHour",
        errors=(403, 404),
        revalidated=True,
    )
    @require_auth_or_display
    def get_ingredient_of_the_hour(self, query: SessionKeyQuery) -> IngredientOfTheHourDto:
        """Get the session's ingredient of the hour, and whether the signed-in user's diet allows it."""
        pick = IngredientOfTheHour().current(self._session(query.session_key))
        diet = Diet.of(get_current_user()) if get_current_display() is None else Diet.of_nobody()
        return IngredientOfTheHourDto.of(pick, diet)

    @BaseApi.endpoint("/<int:event_id>/dismiss", ["POST"], status=204, operation_id="dismissEvent", errors=(404,))
    @require_auth
    def dismiss_event(self, event_id: int) -> None:
        """Hide an event from the signed-in user, who may have dismissed it already; other users still see it."""
        if not self.events.dismiss(event_id, get_current_user()):
            raise not_found("Event", "The specified event does not exist")

    @BaseApi.endpoint("/types", ["GET"], response=list[EventTypeDto], operation_id="listEventTypes")
    @require_auth
    def get_event_types(self) -> list[EventTypeDto]:
        """List the event types that can be configured, each with its own pause."""
        return [EventTypeDto.of(event_type, pause) for event_type, pause in self.events.cooldowns().items()]

    @BaseApi.endpoint(
        "/configs", ["GET"], query=SessionFilterQuery, response=list[EventConfigDto], operation_id="listEventConfigs"
    )
    @require_auth
    def get_event_configs(self, query: SessionFilterQuery) -> list[EventConfigDto]:
        """List the session's effective config per event type, its own over the global; without a known session, all."""
        session = self.session_repository.by_key(query.session_key) if query.session_key is not None else None
        configs = self.events.configs(session)
        return [EventConfigDto.model_validate(config) for config in configs]

    @BaseApi.endpoint(
        "/configs",
        ["POST"],
        body=SaveEventConfigBody,
        response=EventConfigDto,
        operation_id="saveEventConfig",
        errors=(403, 404),
    )
    @require_auth
    def create_event_config(self, body: SaveEventConfigBody) -> EventConfigDto:
        """Create or change the config of an event type, the session's own or the global one."""
        session = self._session(body.session_key) if body.session_key is not None else None
        with guarded():
            if session is None:
                permissions().change_global()
            else:
                permissions().manage_session(session)
        config = self.events.configure(body.event_type, body.enabled, body.frequency_minutes, session=session)
        return EventConfigDto.model_validate(config)

    @BaseApi.endpoint(
        "/party-configs",
        ["GET"],
        query=PartyQuery,
        response=list[EventConfigDto],
        operation_id="listPartyEventConfigs",
        errors=(404,),
    )
    @require_auth
    def get_party_event_configs(self, query: PartyQuery) -> list[EventConfigDto]:
        """List a party's own configs of the event types it shares."""
        return [
            EventConfigDto.model_validate(config) for config in self.events.party_configs(self._party(query.party_id))
        ]

    @BaseApi.endpoint(
        "/party-configs",
        ["POST"],
        body=SavePartyEventConfigBody,
        response=EventConfigDto,
        operation_id="savePartyEventConfig",
        errors=(403, 404),
    )
    @require_auth
    def save_party_event_config(self, body: SavePartyEventConfigBody) -> EventConfigDto:
        """Create or change a party's config of a shared event type, which overrides its sessions' own."""
        party = self._party(body.party_id)
        with guarded():
            permissions().manage_party(party)
        config = self.events.configure(body.event_type, body.enabled, body.frequency_minutes, party=party)
        return EventConfigDto.model_validate(config)

    @BaseApi.endpoint(
        "/configs/<int:config_id>",
        ["PATCH"],
        body=UpdateEventConfigBody,
        response=EventConfigDto,
        operation_id="updateEventConfig",
        errors=(403, 404),
    )
    @require_auth
    def update_event_config(self, config_id: int, body: UpdateEventConfigBody) -> EventConfigDto:
        """Change an event config by id."""
        config = found(self.config_repository.by_id(config_id), "Configuration")
        self._configurable(config)
        self.events.change_config(config, body.model_dump(include=body.model_fields_set))
        return EventConfigDto.model_validate(config)
