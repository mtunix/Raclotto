import { DisconnectOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { formatTime, useLanguage } from "../../lib/language";
import "./ConnectionLost.css";

/** Says that what the screen shows may be out of date, `since` when; nothing while it hears from the server. */
export function ConnectionLost({ since }: { since: number | null }) {
    const { t } = useTranslation();
    const language = useLanguage();

    return (
        // Always there: a live region announces only what changes inside it.
        <div role="status" className="connection-status">
            {since !== null && (
                <div className="connection-lost">
                    <DisconnectOutlined aria-hidden />
                    {t("connection.lostSince", { time: formatTime(new Date(since).toISOString(), language) })}
                </div>
            )}
        </div>
    );
}
