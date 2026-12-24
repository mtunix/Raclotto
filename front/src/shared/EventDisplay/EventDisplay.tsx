import { useEffect, useRef, type ReactNode } from "react";
import { Button, message } from "antd";
import { BellOutlined, CloseOutlined, CopyOutlined, CrownOutlined, FireOutlined, RetweetOutlined, StopOutlined, SwapOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { EventType, type EventDto } from "../../api/generated/model";
import { useAuthStore } from "../../AuthSlice";
import { formatTime, useLanguage } from "../../lib/language";
import { dismissSessionEvent, eventMessage, isAnnouncedOnce, noticedEvent, useCheeseStrike } from "./sessionEvents";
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
};

function Notice({ type, text, onDismiss }: { type: string; text: string; onDismiss?: () => void }) {
    const { t } = useTranslation();
    return (
        <div className="event-notice" role="status">
            <span className="event-notice-icon" aria-hidden>{ICONS[type] ?? <BellOutlined />}</span>
            <span className="event-notice-message">{text}</span>
            {onDismiss && (
                <Button type="text" size="small" icon={<CloseOutlined />} onClick={onDismiss} className="event-notice-dismiss">
                    <span className="event-notice-dismiss-label">{t("events.dismiss")}</span>
                </Button>
            )}
        </div>
    );
}

/**
 * One event the signed-in user hasn't dismissed (`noticedEvent`), as a notice above the page; events a card shows are left
 * to `useEventToasts`. A cheese strike has its own until it ends: dismissed, it would be unknown to the roll
 * options too, and it must not cover a swap somebody still has to make.
 */
export function EventDisplay({ events, onDismiss }: EventDisplayProps) {
    const { t } = useTranslation();
    const language = useLanguage();
    const strikeEnd = useCheeseStrike(events);
    const userId = useAuthStore((state) => state.user?.id);
    const event = noticedEvent(events, userId);

    return (
        <>
            {event && <Notice key={event.id} type={event.event_type} text={eventMessage(event, t)} onDismiss={() => onDismiss(event.id)} />}
            {strikeEnd !== null && (
                <Notice type={EventType.cheese_strike} text={t("events.cheeseStrikeUntil", { time: formatTime(strikeEnd, language) })} />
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
