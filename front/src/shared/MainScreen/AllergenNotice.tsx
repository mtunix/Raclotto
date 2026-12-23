import { Alert, Button, Space } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuthStore } from "../../AuthSlice";
import { myAccount } from "../myAccount";

interface AllergenNoticeProps {
    /** Where the diet is; left out right there, above it. */
    settingsPath?: string;
}

/** Tells whoever had an account before the app learned an allergen, once, that they count as tolerating it. */
export function AllergenNotice({ settingsPath }: AllergenNoticeProps) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const due = useAuthStore((state) => state.user?.allergen_notice_due ?? false);
    if (!due) return null;

    return (
        <Alert
            type="info"
            showIcon
            className="main-screen-notice"
            title={t("diet.newAllergens")}
            description={
                <>
                    <p>{settingsPath ? t("diet.newAllergensExplanation") : t("diet.newAllergensHere")}</p>
                    <Space wrap>
                        {settingsPath && (
                            <Button type="primary" onClick={() => void navigate(settingsPath)}>
                                {t("diet.newAllergensSettings")}
                            </Button>
                        )}
                        <Button onClick={() => myAccount.settleAllergenNotice()}>{t("common.close")}</Button>
                    </Space>
                </>
            }
        />
    );
}
