import { useGetStats } from "../../api/generated/endpoints/stats/stats";
import type { GetStatsParams, StatsDto } from "../../api/generated/model";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { useNewWin, winOf } from "../../shared/bingo/useHeldBingo";
import { useCurrentSession } from "../../shared/currentSession";
import { useHeldBack } from "../../shared/heldBack";

const ignore = () => {};

const POLL = { onErrorRetry, refreshInterval: 5000, revalidateOnFocus: true, revalidateOnReconnect: true };

/** What an answer may give away. Not the id alone: the next pan gets the id of a deleted newest one. */
const newsIn = ({ pans, events }: StatsDto): string[] => [
    ...pans.map((pan) => `pan-${pan.id}-${pan.timestamp}`),
    // Twin pans tell of a pan rolled elsewhere, which this view may not list.
    ...events.map((event) => `event-${event.id}-${event.created_at}`),
];

/** The newest win at bingo the feed tells of in the session; null without one. */
function lastWinIn({ events }: StatsDto, sessionId: number): string | null {
    const won = events.find((event) => event.event_type === "bingo" && event.session_id === sessionId);
    return won ? winOf(won) : null;
}

/**
 * The polled stats, held back while the phones play a new roll. `onShown` takes every answer once it may be shown,
 * `onAnswer` hears of each as it comes.
 */
export function useHeldStats(
    params: GetStatsParams | undefined,
    onShown: (stats: StatsDto) => void,
    onAnswer: () => void = ignore,
): StatsDto | undefined {
    const { answered, held } = useHeldBack(JSON.stringify(params ?? null), newsIn, onShown);
    const onSuccess = (stats: StatsDto) => {
        onAnswer();
        answered(stats);
    };
    const { data } = useGetStats(params, { swr: { ...POLL, onSuccess } });
    const session = useCurrentSession();
    useNewWin(session.key, data && lastWinIn(data, session.id));
    return held(data);
}
