from back.src.api.base_api import BaseApi
from back.src.api.guard import permissions
from back.src.auth.middleware import require_auth
from back.src.dto.stats import StatsDto, StatsQuery
from back.src.interactor.stats import Stats


class StatsApi(BaseApi):
    url_prefix = "/stats"

    @BaseApi.endpoint("", ["GET"], query=StatsQuery, response=StatsDto, operation_id="getStats", revalidated=True)
    @require_auth
    def get_stats(self, query: StatsQuery) -> StatsDto:
        """The dashboard of one session, a party or all time: feed, counters, standings, places and ingredients."""
        return StatsDto.of(Stats().of(query.scope()), permissions())
