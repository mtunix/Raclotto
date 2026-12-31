import { useRef, useState } from "react";
import { Button, Flex, Grid, Segmented, Typography } from "antd";
import { CompressOutlined, ExpandOutlined, FullscreenExitOutlined, FullscreenOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "../../../AuthSlice";
import { useAppStore } from "../../../AppSlice";
import { ConnectionLost } from "../../../shared/connection/ConnectionLost";
import { useConnection } from "../../../shared/connection/useConnection";
import { CheerNotice } from "../../../shared/EventDisplay/EventDisplay";
import { useKnownSessionEvents } from "../../../shared/EventDisplay/sessionEvents";
import { IngredientOfTheHourCard } from "../../../shared/IngredientOfTheHour/IngredientOfTheHourCard";
import { NewYear } from "../../../shared/NewYear/NewYear";
import { effectiveScope, scopesOf, statsParams, type DashboardScope } from "../dashboardScope";
import { useHeldStats } from "../heldStats";
import { usePanCelebration } from "../panCelebration";
import { useFullscreen } from "../useFullscreen";
import { useWakeLock } from "../useWakeLock";
import { BingoGameCard } from "./BingoGameCard";
import { CheersCard } from "./CheersCard";
import { CountersCard } from "./CountersCard";
import { FeedCard } from "./FeedCard";
import { HeadToHeadCard } from "./HeadToHeadCard";
import { IngredientsCard } from "./IngredientsCard";
import { JoinCard } from "./JoinCard";
import { LeaderboardCard } from "./LeaderboardCard";
import { PanCelebration } from "./PanCelebration";
import { ShowOnTvButton } from "./ShowOnTvButton";
import { StandingsCard } from "./StandingsCard";
import "./Dashboard.css";
import { useCurrentSession } from "../../../shared/currentSession";

const SCOPE_LABELS: Record<DashboardScope, string> = {
    session: "dashboard.session",
    party: "dashboard.party",
    allTime: "dashboard.allTime",
};

/**
 * The session, its party or all time at a glance, made to run on a screen at the table: a live feed,
 * tonight's standings and how to join. One polled request per scope feeds every card, and all of them wait until the
 * phones have played a new roll (`useHeldStats`). `onDisplay` it runs on a paired screen (ADR 0026): nobody is signed in,
 * and nobody there follows a link or closes anything.
 */
export function Dashboard({ onDisplay = false }: { onDisplay?: boolean }) {
    const { t } = useTranslation();
    const session = useCurrentSession();
    const user = useAuthStore((state) => state.user);
    const currentUserId = onDisplay ? undefined : user?.id;
    const removeWidthCap = useAppStore((state) => state.removeWidthCap);
    const setRemoveWidthCap = useAppStore((state) => state.setRemoveWidthCap);
    const [chosen, setChosen] = useState<DashboardScope>("session");
    const containerRef = useRef<HTMLDivElement>(null);
    const { fullscreen, supported, toggle } = useFullscreen(containerRef);
    const filled = fullscreen || onDisplay;
    useWakeLock(filled);

    const scopes = scopesOf(session, onDisplay);
    const scope = effectiveScope(chosen, session, onDisplay);
    const tonight = scope !== "allTime";
    const params = statsParams(scope, session);
    // Not on a phone, unless it fills the screen: there the card would cover the page someone is reading.
    const breakpoints = Grid.useBreakpoint();
    const wide = breakpoints.lg ?? false;
    const bigScreen = tonight && (filled || wide);
    const { lostSince, heard } = useConnection();
    const connected = lostSince === null;
    const { celebration, answered, dismiss } = usePanCelebration(JSON.stringify(params ?? null), bigScreen && connected);
    const stats = useHeldStats(params, answered, heard);
    const places = scope === "party" ? stats?.places.map((place) => place.session) : undefined;
    // A display may not ask for the events, but gets the same in its stats, a party's with those of the other tables.
    const { data: known } = useKnownSessionEvents(onDisplay ? "" : session.key);
    const events = (onDisplay ? stats?.events.filter((event) => event.session_id === session.id) : known) ?? [];
    const joinCode = tonight ? session.join_code : undefined;

    return (
        <div ref={containerRef} className={`dashboard ${filled ? "dashboard-fullscreen" : ""}`}>
            {/* First, so that in fullscreen its close button is the first stop of the Tab key. */}
            <PanCelebration
                celebration={celebration}
                place={places?.find((place) => place.id === celebration?.pan.session_id)}
                onDismiss={onDisplay ? undefined : dismiss}
            />
            {session.active && <NewYear bigScreen={bigScreen} dismissable={!onDisplay} />}
            {onDisplay && !session.active && <div className="dashboard-ended">{t("display.ended")}</div>}
            {/* The page's own notices are behind what fills the screen, and a paired one has none. */}
            {filled && <CheerNotice events={events} />}
            <ConnectionLost since={lostSince} />
            <Flex justify="space-between" align="center" wrap="wrap" gap={8} className="dashboard-toolbar">
                {scopes.length > 1 ? (
                    <Segmented<DashboardScope>
                        value={scope}
                        onChange={setChosen}
                        options={scopes.map((value) => ({ value, label: t(SCOPE_LABELS[value]) }))}
                    />
                ) : (
                    <Typography.Title level={1} ellipsis className="display-face dashboard-session-name">{session.name}</Typography.Title>
                )}
                <Flex gap={8}>
                    {!filled && session.active && session.may_manage && <ShowOnTvButton sessionId={session.id} />}
                    {supported && (
                        <Button icon={fullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />} onClick={toggle}>
                            <span className="dashboard-toolbar-label">
                                {fullscreen ? t("dashboard.exitFullscreen") : t("dashboard.fullscreen")}
                            </span>
                        </Button>
                    )}
                    {/* A phone has no width to cap, and no room for a third button in this row. */}
                    {!filled && breakpoints.sm && (
                        <Button
                            icon={removeWidthCap ? <CompressOutlined /> : <ExpandOutlined />}
                            onClick={() => setRemoveWidthCap(!removeWidthCap)}
                        >
                            <span className="dashboard-toolbar-label">
                                {removeWidthCap ? t("dashboard.capWidth") : t("dashboard.removeWidthCap")}
                            </span>
                        </Button>
                    )}
                </Flex>
            </Flex>

            {tonight && (
                <Flex vertical gap={16}>
                    <CountersCard counters={stats?.counters} favorite={stats?.ingredients_most_used[0]} />
                    {scope === "party" && stats && <HeadToHeadCard places={stats.places} />}
                    {scope === "party" && <CheersCard />}
                    <IngredientOfTheHourCard sessionKey={session.key} onBigScreen />
                </Flex>
            )}

            <div className={joinCode ? "dashboard-grid dashboard-grid-join" : "dashboard-grid"}>
                {joinCode && (
                    // Nobody scans their own phone: the QR code is for a screen at the table.
                    <div className={filled ? "dashboard-area-join" : "dashboard-area-join dashboard-join-col"}>
                        <JoinCard joinCode={joinCode} active={session.active} large={filled} canCopy={!onDisplay} />
                    </div>
                )}
                <div className="dashboard-area-feed">
                    <FeedCard pans={stats?.pans} events={stats?.events ?? []} places={places} live={tonight} connected={connected} />
                </div>
                <div className="dashboard-area-standings">
                    {tonight ? (
                        <StandingsCard participants={stats?.standings ?? []} currentUserId={currentUserId} />
                    ) : (
                        <LeaderboardCard entries={stats?.leaderboard ?? []} currentUserId={currentUserId} />
                    )}
                    {scope === "session" && <BingoGameCard onDisplay={onDisplay} />}
                </div>
                <div className="dashboard-area-ingredients">
                    <IngredientsCard rated={stats?.ingredients_top_rated ?? []} used={stats?.ingredients_most_used ?? []} />
                </div>
            </div>
        </div>
    );
}
