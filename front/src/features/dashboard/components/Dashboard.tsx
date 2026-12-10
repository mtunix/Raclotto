import { useRef, useState } from "react";
import { Button, Col, Flex, Row, Segmented } from "antd";
import { CompressOutlined, ExpandOutlined, FullscreenExitOutlined, FullscreenOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "../../../AuthSlice";
import { useAppStore } from "../../../AppSlice";
import { useGetStats } from "../../../api/generated/endpoints/stats/stats";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { IngredientOfTheHourCard } from "../../../shared/IngredientOfTheHour/IngredientOfTheHourCard";
import { effectiveScope, scopesOf, statsParams, type DashboardScope } from "../dashboardScope";
import { useFullscreen } from "../useFullscreen";
import { CountersCard } from "./CountersCard";
import { FeedCard } from "./FeedCard";
import { HeadToHeadCard } from "./HeadToHeadCard";
import { IngredientsCard } from "./IngredientsCard";
import { JoinCard } from "./JoinCard";
import { LeaderboardCard } from "./LeaderboardCard";
import { StandingsCard } from "./StandingsCard";
import "./Dashboard.css";

const POLL = { onErrorRetry, refreshInterval: 5000, revalidateOnFocus: true, revalidateOnReconnect: true };

const SCOPE_LABELS: Record<DashboardScope, string> = {
    session: "dashboard.session",
    party: "dashboard.party",
    allTime: "dashboard.allTime",
};

/**
 * The session, its party or all time at a glance, made to run on a screen at the table: a live feed,
 * tonight's standings and how to join. One polled request per scope feeds every card.
 */
export function Dashboard() {
    const { t } = useTranslation();
    const session = useAppStore((state) => state.session);
    const currentUser = useAuthStore((state) => state.user);
    const removeWidthCap = useAppStore((state) => state.removeWidthCap);
    const setRemoveWidthCap = useAppStore((state) => state.setRemoveWidthCap);
    const [chosen, setChosen] = useState<DashboardScope>("session");
    const containerRef = useRef<HTMLDivElement>(null);
    const { fullscreen, supported, toggle } = useFullscreen(containerRef);

    const scope = effectiveScope(chosen, session);
    const { data: stats } = useGetStats(statsParams(scope, session), { swr: POLL });
    const tonight = scope !== "allTime";
    const places = scope === "party" ? stats?.places.map((place) => place.session) : undefined;

    return (
        <div ref={containerRef} className={`dashboard ${fullscreen ? "dashboard-fullscreen" : ""}`}>
            <Flex justify="space-between" align="center" wrap="wrap" gap={8} className="dashboard-toolbar">
                <Segmented<DashboardScope>
                    value={scope}
                    onChange={setChosen}
                    options={scopesOf(session).map((value) => ({ value, label: t(SCOPE_LABELS[value]) }))}
                />
                <Flex gap={8}>
                    {supported && (
                        <Button icon={fullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />} onClick={toggle}>
                            <span className="dashboard-toolbar-label">
                                {fullscreen ? t("dashboard.exitFullscreen") : t("dashboard.fullscreen")}
                            </span>
                        </Button>
                    )}
                    {!fullscreen && (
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

            {tonight && session && (
                <Row gutter={[16, 16]} className="dashboard-hero">
                    <Col xs={24} lg={session.join_code ? 16 : 24}>
                        <Flex vertical gap={16} className="full-height">
                            <CountersCard counters={stats?.counters} favorite={stats?.ingredients_most_used[0]} />
                            {scope === "party" && stats && <HeadToHeadCard places={stats.places} />}
                            <IngredientOfTheHourCard sessionKey={session.key} />
                        </Flex>
                    </Col>
                    {session.join_code && (
                        // Nobody scans their own phone: the QR code is for a screen at the table.
                        <Col xs={24} lg={8} className={fullscreen ? undefined : "dashboard-join-col"}>
                            <JoinCard joinCode={session.join_code} active={session.active} large={fullscreen} />
                        </Col>
                    )}
                </Row>
            )}

            <div className="dashboard-grid">
                <div className="dashboard-area-feed">
                    <FeedCard pans={stats?.pans ?? []} events={stats?.events ?? []} places={places} live={tonight} />
                </div>
                <div className="dashboard-area-standings">
                    {tonight ? (
                        <StandingsCard participants={stats?.standings ?? []} currentUserId={currentUser?.id} />
                    ) : (
                        <LeaderboardCard entries={stats?.leaderboard ?? []} currentUserId={currentUser?.id} />
                    )}
                </div>
                <div className="dashboard-area-ingredients">
                    <IngredientsCard rated={stats?.ingredients_top_rated ?? []} used={stats?.ingredients_most_used ?? []} />
                </div>
            </div>
        </div>
    );
}
