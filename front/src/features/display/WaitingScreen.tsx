import { Typography } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { BrandLogo } from "../../shared/BrandLogo/BrandLogo";
import { ConnectionLost } from "../../shared/connection/ConnectionLost";

/** In two halves, as people read a code out. */
const spaced = (code: string) => `${code.slice(0, code.length / 2)} ${code.slice(code.length / 2)}`;

/** The code to pair this screen with, read from across the room, and where to type it. */
export function WaitingScreen({ code, failed, lostSince }: { code: string | null; failed: boolean; lostSince: number | null }) {
    const { t } = useTranslation();

    return (
        <main className="tv tv-waiting">
            <BrandLogo width={220} alt="" />
            <Typography.Title level={1} className="display-face tv-title">{t("display.waitingTitle")}</Typography.Title>
            <div role="status" className="tv-code-place">
                {code ? (
                    <p className="tv-code" translate="no">{spaced(code)}</p>
                ) : (
                    <p className="tv-text">{failed ? t("display.openFailed") : t("display.opening")}</p>
                )}
            </div>
            {code && <p className="tv-text">{t("display.whereToType")}</p>}
            {code && <ConnectionLost since={lostSince} />}
            <Link to="/" className="tv-leave">{t("display.noScreen")}</Link>
        </main>
    );
}
