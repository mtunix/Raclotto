import { Button, Popover } from "antd";
import { DesktopOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { SCREENS, tvAddress } from "../../settings/screens";

/** How to get this dashboard onto a TV where nobody signs in; the way to type its code. */
export function ShowOnTvButton({ sessionId }: { sessionId: number }) {
    const { t } = useTranslation();
    const navigate = useNavigate();

    return (
        <Popover
            trigger="click"
            placement="bottom"
            classNames={{ root: "dashboard-tv-popover" }}
            content={
                <div className="dashboard-tv-hint">
                    <p>{t("display.hint", { address: tvAddress() })}</p>
                    <Button type="primary" onClick={() => void navigate(`/${sessionId}/settings#${SCREENS}`)}>
                        {t("display.enterCode")}
                    </Button>
                </div>
            }
        >
            <Button icon={<DesktopOutlined />} aria-label={t("display.onTv")}>
                <span className="dashboard-toolbar-label">{t("display.onTv")}</span>
            </Button>
        </Popover>
    );
}
