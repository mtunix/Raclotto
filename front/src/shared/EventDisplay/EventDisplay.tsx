import { useEffect, useRef, type ReactNode } from "react";
import { Button, message } from "antd";
import { BellOutlined, CloseOutlined, CopyOutlined, CrownOutlined, FireOutlined, RetweetOutlined, StopOutlined, SwapOutlined, TeamOutlined, WarningOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { EventType, type EventDto } from "../../api/generated/model";
import { useAuthStore } from "../../AuthSlice";
import { formatTime, useLanguage } from "../../lib/language";
import { allergenWarnings, dismissSessionEvent, eventMessage, isAnnouncedOnce, noticedEvent, noticeMessage, roundPanOf, useCheeseStrike, useCurrentEvents } from "./sessionEvents";
import "./EventDisplay.css";

const ICONS: Partial<Record<string, ReactNode>> = {
    [EventType.pan_swap]: <SwapOutlined />,
    [EventType.ingredient_of_the_hour]: <FireOutlined />,
    [EventType.twin_pan]: <CopyOutlined />,
    [EventType.golden_pan]: <CrownOutlined />,
    [EventType.cheese_strike]: <StopOutlined />,
    [EventType.sauce_roulette]: <RetweetOutlined />,
};

type EventDisplayProps = {
    events: EventDto[];
    onDismiss: (eventId: number) => void;
    /** Opens the pan a round served the user. */
    onShowPan: (panId: number) => void;
    /** Given where the table may be looking on: says only that there is an allergen warning, and leads to where it is shown. */
    onShowPrivately?: () => void;
};

type NoticeProps = { icon: ReactNode; text: string; warns?: boolean; onShow?: () => void; showLabel?: string; onDismiss?: () => void };

function Notice({ icon, text, warns = false, onShow, showLabel, onDismiss }: NoticeProps) {
    const { t } = useTranslation();
    return (
        <div className={warns ? "event-notice event-notice-warning" : "event-notice"} role={warns ? "alert" : "status"}>
            <span className="event-notice-icon" aria-hidden>{icon}</span>
            <div className="event-notice-body">
                <span className="event-notice-message">{text}</span>
                {onShow && <Button type="primary" onClick={onShow}>{showLabel ?? t("events.round.show")}</Button>}
            </div>
            {onDismiss && (
                <Button type="text" size="small" icon={<CloseOutlined />} onClick={onDismiss} className="event-notice-dismiss">
                    <span className="event-notice-dismiss-label">{t("events.dismiss")}</span>
                </Button>
            )}
        </div>
    );
}

/**
 * One event the signed-in user hasn't dismissed (`noticedEvent`) and can still act on, as a notice above the page; events a card shows are left
 * to `useEventToasts`. A cheese strike has its own until it ends: dismissed, it would be unknown to the roll
 * options too, and it must not cover a swap somebody still has to make. An allergen somebody added comes before all of them.
 */
export function EventDisplay({ events, onDismiss, onShowPan, onShowPrivately }: EventDisplayProps) {
    const { t } = useTranslation();
    const language = useLanguage();
    const strikeEnd = useCheeseStrike(events);
    const userId = useAuthStore((state) => state.user?.id);
    const event = noticedEvent(useCurrentEvents(events), userId);
    const served = event && roundPanOf(event, userId);
    const warnings = allergenWarnings(events);

    return (
        <>
            {onShowPrivately && warnings.length > 0 && (
                <Notice warns icon={<BellOutlined />} text={t("events.allergenAdded.hidden")} onShow={onShowPrivately} showLabel={t("events.allergenAdded.show")} />
            )}
            {!onShowPrivately && warnings.map((warning) => (
                <Notice key={warning.id} warns icon={<WarningOutlined />} text={noticeMessage(warning, t)} onDismiss={() => onDismiss(warning.id)} />
            ))}
            {event && (
                <Notice
                    key={event.id}
                    icon={served === undefined ? (ICONS[event.event_type] ?? <BellOutlined />) : <TeamOutlined />}
                    text={noticeMessage(event, t)}
                    onShow={served === undefined ? undefined : () => onShowPan(served)}
                    onDismiss={() => onDismiss(event.id)}
                />
            )}
            {strikeEnd !== null && (
                <Notice icon={ICONS[EventType.cheese_strike]} text={t("events.cheeseStrikeUntil", { time: formatTime(strikeEnd, language) })} />
            )}
        </>
    );
}

/** Announces the newest event a card shows as a toast, once, and dismisses every such event, so none waits in the notice. */
export function useEventToasts(sessionKey: string, events: EventDto[]) {
    const { t } = useTranslation();
    const handledRef = useRef(new Set<number>());

    useEffect(() => {
        const fresh = events.filter((event) => isAnnouncedOnce(event) && !handledRef.current.has(event.id));
        const newest = fresh.at(0);
        if (!newest) return;
        for (const event of fresh) {
            handledRef.current.add(event.id);
            dismissSessionEvent(sessionKey, event.id).catch((error: unknown) => {
                console.error("Failed to dismiss event:", error);
            });
        }
        void message.open({
            type: "info",
            icon: <span className="event-toast-icon">{ICONS[newest.event_type] ?? <BellOutlined />}</span>,
            content: eventMessage(newest, t),
            duration: 6,
        });
    }, [events, sessionKey, t]);
}
