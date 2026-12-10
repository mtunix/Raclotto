import { useEffect, useRef, type ReactNode } from "react";
import { Button, message } from "antd";
import { BellOutlined, CloseOutlined, CopyOutlined, FireOutlined, SwapOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { EventType, type EventDto } from "../../api/generated/model";
import { dismissSessionEvent, eventMessage, isAnnouncedOnce } from "./sessionEvents";
import "./EventDisplay.css";

const ICONS: Partial<Record<string, ReactNode>> = {
    [EventType.pan_swap]: <SwapOutlined />,
    [EventType.ingredient_of_the_hour]: <FireOutlined />,
    [EventType.twin_pan]: <CopyOutlined />,
};

type EventDisplayProps = {
    events: EventDto[];
    onDismiss: (eventId: number) => void;
};

/** The newest event the signed-in user hasn't dismissed, as a notice above the page; events a card shows are left to `useEventToasts`. */
export function EventDisplay({ events, onDismiss }: EventDisplayProps) {
    const { t } = useTranslation();
    const event = events.find((candidate) => !isAnnouncedOnce(candidate));
    if (!event) {
        return null;
    }

    return (
        <div className="event-notice" role="status">
            <span className="event-notice-icon">{ICONS[event.event_type] ?? <BellOutlined />}</span>
            <span className="event-notice-message">{eventMessage(event, t)}</span>
            <Button type="text" size="small" icon={<CloseOutlined />} onClick={() => onDismiss(event.id)} className="event-notice-dismiss">
                <span className="event-notice-dismiss-label">{t("events.dismiss")}</span>
            </Button>
        </div>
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
