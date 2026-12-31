import { useEffect, useRef, type ReactNode } from "react";
import { Button, message } from "antd";
import { BellOutlined, CloseOutlined, StopOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { EventDto } from "../../api/generated/model";
import { useAuthStore } from "../../AuthSlice";
import { formatTime, useLanguage } from "../../lib/language";
import { eventIcon, eventMessage, isAnnouncedOnce, noticeMessage } from "./eventKinds";
import { allergenWarnings, dismissSessionEvent, noticedEvent, roundPanOf, useCheeseStrike, useCurrentEvents } from "./sessionEvents";
import "./EventDisplay.css";

type EventDisplayProps = {
    events: EventDto[];
    onDismiss: (eventId: number) => void;
    /** Opens the pan a round served the user. */
    onShowPan: (panId: number) => void;
    /**
     * Given where the table may be looking on, whom no event addresses as "you" there: says only that there is an allergen
     * warning, and leads to where it is shown.
     */
    onShowPrivately?: () => void;
};

type NoticeProps = { icon: ReactNode; text: string; warns?: boolean; onShow?: () => void; showLabel?: string; showing?: boolean; onDismiss?: () => void };

/** One line at the top of a page, with a way to what it is about. */
export function Notice({ icon, text, warns = false, onShow, showLabel, showing, onDismiss }: NoticeProps) {
    const { t } = useTranslation();
    return (
        <div className={warns ? "event-notice event-notice-warning" : "event-notice"} role={warns ? "alert" : "status"}>
            <span className="event-notice-icon" aria-hidden>{icon}</span>
            <div className="event-notice-body">
                <span className="event-notice-message">{text}</span>
                {onShow && <Button type="primary" loading={showing} onClick={onShow}>{showLabel ?? t("events.round.show")}</Button>}
            </div>
            {onDismiss && (
                <Button type="text" size="small" icon={<CloseOutlined />} onClick={onDismiss} className="event-notice-dismiss">
                    <span className="event-notice-dismiss-label">{t("events.dismiss")}</span>
                </Button>
            )}
        </div>
    );
}

/** The newest greeting from another table while it is news; dismissing it hides those before it, too. */
export function CheerNotice({ events, onDismiss }: { events: EventDto[]; onDismiss?: (eventId: number) => void }) {
    const { t } = useTranslation();
    const cheers = useCurrentEvents(events).filter(({ event_type }) => event_type === "cheer");
    const newest = cheers.at(0);
    if (newest === undefined) return null;
    return (
        <Notice
            key={newest.id}
            icon={eventIcon(newest)}
            text={eventMessage(newest, t)}
            onDismiss={onDismiss && (() => cheers.forEach(({ id }) => onDismiss(id)))}
        />
    );
}

/**
 * One event the signed-in user hasn't dismissed (`noticedEvent`) and can still act on, as a notice above the page; events a card shows are left
 * to `useEventToasts`. A cheese strike has its own until it ends: dismissed, it would be unknown to the roll
 * options too, and it must not cover a swap somebody still has to make; nor must a greeting from another table, which has
 * its own as well. An allergen somebody added comes before all of them.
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
                <Notice key={warning.id} warns icon={eventIcon(warning)} text={noticeMessage(warning, t)} onDismiss={() => onDismiss(warning.id)} />
            ))}
            {event && (
                <Notice
                    key={event.id}
                    icon={eventIcon(event)}
                    text={onShowPrivately ? eventMessage(event, t) : noticeMessage(event, t, userId)}
                    onShow={served === undefined ? undefined : () => onShowPan(served)}
                    onDismiss={() => onDismiss(event.id)}
                />
            )}
            <CheerNotice events={events} onDismiss={onDismiss} />
            {strikeEnd !== null && (
                <Notice icon={<StopOutlined />} text={t("events.cheeseStrikeUntil", { time: formatTime(strikeEnd, language) })} />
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
            icon: <span className="event-toast-icon">{eventIcon(newest)}</span>,
            content: eventMessage(newest, t),
            duration: 6,
        });
    }, [events, sessionKey, t]);
}
