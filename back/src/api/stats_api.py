from dataclasses import replace

from back.src.api.base_api import BaseApi, knows_cheers
from back.src.api.guard import permissions
from back.src.auth.middleware import get_current_display, require_auth_or_display
from back.src.dto.stats import StatsDto, StatsQuery
from back.src.interactor.stats import Stats


class StatsApi(BaseApi):
    url_prefix = "/stats"

    @BaseApi.endpoint(
        "", ["GET"], query=StatsQuery, response=StatsDto, operation_id="getStats", errors=(403,), revalidated=True
    )
    @require_auth_or_display
    def get_stats(self, query: StatsQuery) -> StatsDto:
        """The dashboard of one session, a party or all time: feed, counters, standings, places and ingredients."""
        dashboard = Stats().of(query.scope())
        if not knows_cheers():
            dashboard = replace(dashboard, events=[each for each in dashboard.events if each.event_type != "cheer"])
        if get_current_display() is not None:
            # It names everybody who was ever at any table, and a display stands at one.
            dashboard = replace(dashboard, leaderboard=[])
        return StatsDto.of(dashboard, permissions())
