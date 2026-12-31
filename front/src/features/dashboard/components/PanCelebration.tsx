import { useEffect, useRef, useState } from "react";
import { Button, Flex, Tag, Typography } from "antd";
import { CloseOutlined, CrownOutlined, FireOutlined, RiseOutlined, TeamOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { IngredientType } from "../../../api/generated/model";
import type { EventDto, PanDto, SessionSummaryDto } from "../../../api/generated/model";
import { formatNumber, useLanguage } from "../../../lib/language";
import { displayName } from "../../../shared/displayName";
import { eventMessage, feedIcon } from "../../../shared/EventDisplay/eventKinds";
import { IngredientDisplay } from "../../../shared/IngredientDisplay/IngredientDisplay";
import { UserAvatar } from "../../../shared/UserAvatar/UserAvatar";
import type { Celebration } from "../panCelebration";
import { PlaceTag } from "./DashboardCard";
import { overlayOpen } from "../overlayOpen";
import "./PanCelebration.css";

const { Text } = Typography;

/** More ingredients than this take the smaller type. */
const LARGE_INGREDIENTS = 10;

/** All ingredients, as far as they fit: `onHidden` hears how many the screen has no room for. */
function Ingredients({ pan, onHidden }: { pan: PanDto; onHidden: (count: number) => void }) {
    const listRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const list = listRef.current;
        if (!list) return;
        const observer = new ResizeObserver(() => {
            const bottom = list.offsetTop + list.clientHeight + 1;
            const badges = [...list.children].filter((child) => child instanceof HTMLElement);
            onHidden(badges.filter((badge) => badge.offsetTop + badge.offsetHeight > bottom).length);
        });
        observer.observe(list);
        return () => observer.disconnect();
    }, [onHidden]);

    return (
        <div
            ref={listRef}
            className={`pan-celebration-ingredients ${pan.ingredients.length > LARGE_INGREDIENTS ? "pan-celebration-many" : ""}`}
        >
            {[IngredientType.FILL, IngredientType.SAUCE].flatMap((type) =>
                pan.ingredients.filter((ingredient) => ingredient.type === type).map((ingredient) => (
                    <IngredientDisplay key={ingredient.id} ingredient={ingredient} variant="badge" showTags={false} />
                )),
            )}
        </div>
    );
}

function CelebratedPan({ celebration: { pan, events }, place, levelUp }: {
    celebration: Celebration;
    place?: SessionSummaryDto;
    levelUp?: string | null;
}) {
    const { t } = useTranslation();
    const language = useLanguage();
    const [hidden, setHidden] = useState(0);

    return (
        <div aria-hidden className="pan-celebration-content">
            <div className="pan-celebration-head">
                <UserAvatar user={pan.author} size="large" className="pan-celebration-avatar" />
                <div className="pan-celebration-titles">
                    <Text className="pan-celebration-who">{t("dashboard.rolled", { name: pan.author?.name ?? "?" })}</Text>
                    <Text strong className="pan-celebration-name">{displayName(pan.name, t)}</Text>
                </div>
            </div>
            {levelUp && <Text strong className="pan-celebration-level"><RiseOutlined /> {levelUp}</Text>}
            {pan.highlights.includes("golden_pan") && (
                <Text strong className="pan-celebration-level"><CrownOutlined /> {t("generate.goldenPan")}</Text>
            )}
            {events.map((event) => (
                <Text key={event.id} strong className="pan-celebration-event">
                    {feedIcon(event)} {eventMessage(event, t)}
                </Text>
            ))}
            <Ingredients pan={pan} onHidden={setHidden} />
            <Flex wrap="wrap" justify="center" gap={8} className="pan-celebration-details">
                {hidden > 0 && <Tag className="pan-celebration-hidden">+{formatNumber(hidden, language)}</Tag>}
                {place && <PlaceTag place={place} />}
                {pan.ingredient_of_the_hour && (
                    <Tag color="gold" icon={<FireOutlined />}>{t("ingredientOfTheHour.title")}</Tag>
                )}
                {pan.preparation_type && <Tag>{pan.preparation_type.name}</Tag>}
                {pan.rolled_cheese && pan.cheese_level !== null && (
                    <Tag>{t("generate.cheeseLevel")}: {formatNumber(pan.cheese_level, language)}</Tag>
                )}
            </Flex>
        </div>
    );
}

/** What announces a round before its pans. */
function RoundTitle({ round, place }: { round: EventDto; place?: SessionSummaryDto }) {
    const { t } = useTranslation();
    return (
        <div aria-hidden className="pan-celebration-content">
            <TeamOutlined className="pan-celebration-round-icon" />
            <Text strong className="pan-celebration-name">{t("events.round.title")}</Text>
            <Text className="pan-celebration-who">{eventMessage(round, t)}</Text>
            {place && <Flex justify="center" className="pan-celebration-details"><PlaceTag place={place} /></Flex>}
        </div>
    );
}

/**
 * A pan just rolled, or the title of a round, large over the dashboard. Clicks pass through all but its close button. Screen
 * readers hear of the pan, its first ingredients and its events from the feed below, so only the level is
 * announced here. It stays inside the dashboard, never in a portal: in fullscreen nothing outside shows.
 */
export function PanCelebration({ celebration, place, onDismiss }: {
    celebration: Celebration | null;
    /** Where the pan was rolled, if the dashboard shows more than one place. */
    place?: SessionSummaryDto;
    /** Left out on a paired screen, where nobody is to close it. */
    onDismiss?: () => void;
}) {
    const { t } = useTranslation();
    const showing = celebration !== null;

    useEffect(() => {
        if (!showing || !onDismiss) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape" && !overlayOpen()) onDismiss();
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [showing, onDismiss]);

    const pan = celebration?.pan;
    const round = celebration?.round;
    const name = pan?.author?.name ?? "?";
    const level = round ? null : pan?.reached_level;
    const levelUp = level && t("dashboard.levelUp", { name, level: t(level.name, { defaultValue: level.name }) });

    return (
        <>
            {/* Always there: a live region announces only what changes inside it. */}
            <div role="status" className="pan-celebration-status">{levelUp}</div>
            {celebration && pan && (
                <div className="pan-celebration">
                    <div
                        role="group"
                        aria-label={round ? eventMessage(round, t) : `${t("dashboard.rolled", { name })} ${displayName(pan.name, t)}`}
                        className="pan-celebration-card"
                    >
                        {/* Outlives the card's content, so the focus stays on it from one pan to the next. */}
                        {onDismiss && (
                            <Button
                                type="text"
                                size="large"
                                icon={<CloseOutlined />}
                                aria-label={t("common.close")}
                                onClick={onDismiss}
                                className="pan-celebration-close"
                            />
                        )}
                        {round ? (
                            <RoundTitle key={celebration.key} round={round} place={place} />
                        ) : (
                            <CelebratedPan key={celebration.key} celebration={celebration} place={place} levelUp={levelUp} />
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
