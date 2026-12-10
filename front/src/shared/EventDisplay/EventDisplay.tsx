import type { ReactNode } from "react";
import { Button } from "antd";
import { BellOutlined, CloseOutlined, CopyOutlined, FireOutlined, SwapOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { EventType, type EventDto } from "../../api/generated/model";
import { eventMessage } from "./sessionEvents";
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

/** The newest event the signed-in user hasn't dismissed, as a notice above the page. */
export function EventDisplay({ events, onDismiss }: EventDisplayProps) {
    const { t } = useTranslation();
    const event = events.at(0);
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
