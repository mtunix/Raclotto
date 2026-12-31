import { useEffect, useState } from "react";
import { Flex, Rate, Tag, Typography } from "antd";
import { CrownOutlined, FireOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { IngredientType } from "../../../api/generated/model";
import type { EventDto, PanDto, SessionSummaryDto } from "../../../api/generated/model";
import { formatNumber, formatWhen, useLanguage } from "../../../lib/language";
import { eventOutcome, feedIcon } from "../../../shared/EventDisplay/eventKinds";
import { IngredientDisplay } from "../../../shared/IngredientDisplay/IngredientDisplay";
import { displayName } from "../../../shared/displayName";
import { feedItems } from "../dashboardFeed";
import { DashboardCard, PlaceTag } from "./DashboardCard";
import { UserAvatar } from "../../../shared/UserAvatar/UserAvatar";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { PanIcon } from "../../../shared/icons/DomainIcons";

const { Text } = Typography;

/** A feed entry names this many ingredients and counts the rest, so a big pan stays one short entry. */
const FEED_INGREDIENTS = 4;

/** The current time, ticking every half minute, so "3 minutes ago" keeps up without new data. */
function useNow(): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30000);
        return () => window.clearInterval(timer);
    }, []);
    return now;
}

function PanFeedItem({ pan, place, now }: { pan: PanDto; place?: SessionSummaryDto; now: number }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const fills = pan.ingredients.filter((ingredient) => ingredient.type === IngredientType.FILL);
    const sauces = pan.ingredients.filter((ingredient) => ingredient.type === IngredientType.SAUCE);

    return (
        <li className="dashboard-feed-item dashboard-feed-pan">
            <UserAvatar user={pan.author} size={44} />
            <div className="dashboard-feed-content">
                <Flex justify="space-between" align="baseline" gap={8} wrap="wrap">
                    <Text className="dashboard-feed-headline">
                        {t("dashboard.rolled", { name: pan.author?.name ?? "?" })}{" "}
                        <Text strong>{displayName(pan.name, t)}</Text>
                    </Text>
                    <Text type="secondary" className="dashboard-feed-time">
                        <time dateTime={pan.timestamp}>{formatWhen(pan.timestamp, language, now)}</time>
                    </Text>
                </Flex>
                <Flex wrap="wrap" gap={4} className="dashboard-feed-ingredients">
                    {[...fills, ...sauces].slice(0, FEED_INGREDIENTS).map((ingredient) => (
                        <IngredientDisplay
                            key={`${ingredient.type}-${ingredient.id}`}
                            ingredient={ingredient}
                            variant="badge"
                            showTags={false}
                            showIcon={true}
                        />
                    ))}
                    {pan.ingredients.length > FEED_INGREDIENTS && (
                        <Tag className="dashboard-feed-more">+{formatNumber(pan.ingredients.length - FEED_INGREDIENTS, language)}</Tag>
                    )}
                </Flex>
                <Flex wrap="wrap" align="center" gap={8} className="dashboard-feed-meta">
                    {place && <PlaceTag place={place} />}
                    {pan.ratings.length > 0 ? (
                        <>
                            <Rate value={pan.rating} disabled allowHalf className="dashboard-rating" />
                            <Text type="secondary">{t("recap.ratingCount", { count: pan.ratings.length })}</Text>
                        </>
                    ) : (
                        <Text type="secondary">{t("dashboard.notRatedYet")}</Text>
                    )}
                    {pan.highlights.includes("golden_pan") && (
                        <Tag color="gold" icon={<CrownOutlined />} className="dashboard-feed-tag">{t("generate.goldenPan")}</Tag>
                    )}
                    {pan.ingredient_of_the_hour && (
                        <Tag color="gold" icon={<FireOutlined />} className="dashboard-feed-tag">
                            {t("ingredientOfTheHour.title")}
                        </Tag>
                    )}
                    {pan.preparation_type && <Tag className="dashboard-feed-tag">{pan.preparation_type.name}</Tag>}
                </Flex>
            </div>
        </li>
    );
}

function EventFeedItem({ event, place, now }: { event: EventDto; place?: SessionSummaryDto; now: number }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const hour = event.event_type === "ingredient_of_the_hour";

    return (
        <li className={`dashboard-feed-item dashboard-feed-event ${hour ? "dashboard-feed-event-hour" : ""}`}>
            <span className="dashboard-feed-event-icon" aria-hidden>
                {feedIcon(event)}
            </span>
            <Flex justify="space-between" align="baseline" gap={8} wrap="wrap" className="dashboard-feed-content">
                <Flex align="center" gap={8} wrap="wrap">
                    {place && <PlaceTag place={place} />}
                    <Text strong>{eventOutcome(event, t)}</Text>
                </Flex>
                <Text type="secondary" className="dashboard-feed-time">
                    <time dateTime={event.created_at}>{formatWhen(event.created_at, language, now)}</time>
                </Text>
            </Flex>
        </li>
    );
}

/**
 * The newest pans and events, newest first; `places` (a party's sessions) tags each with where it
 * happened, and is left out where there is only one place. Without `pans` they are still loading; without a
 * connection nothing says that they are up to date.
 */
export function FeedCard({ pans, events, places, live, connected }: {
    pans?: PanDto[];
    events: EventDto[];
    places?: SessionSummaryDto[];
    live: boolean;
    connected: boolean;
}) {
    const { t } = useTranslation();
    const now = useNow();
    const items = feedItems(pans ?? [], events);
    const placeOf = (sessionId: number) => places?.find((place) => place.id === sessionId);

    return (
        <DashboardCard
            title={live ? t("dashboard.liveFeed") : t("dashboard.pans")}
            extra={connected && <span className="dashboard-live-dot" aria-label={t("dashboard.live")} />}
        >
            {items.length === 0 && <EmptyState compact icon={<PanIcon />} title={t("dashboard.feedEmpty")} />}
            {/* Also while empty, so that the first pan is announced; not before the first answer, or all of it would be. */}
            {pans && (
                <ul className="dashboard-feed" aria-live="polite">
                    {items.map((item) =>
                        item.kind === "pan" ? (
                            <PanFeedItem key={item.key} pan={item.pan} place={placeOf(item.pan.session_id)} now={now} />
                        ) : (
                            <EventFeedItem key={item.key} event={item.event} place={placeOf(item.event.session_id)} now={now} />
                        ),
                    )}
                </ul>
            )}
        </DashboardCard>
    );
}
