import { SyncOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../../AppSlice";
import { Notice } from "../EventDisplay/EventDisplay";
import { page, useUpdate } from "./update";

/** Says that there is a new version, for whoever stays on their page; it moves nothing under a pan being drawn. */
export function UpdateNotice() {
    const { t } = useTranslation();
    const update = useUpdate();
    const drawing = useAppStore((state) => state.roll === "drawing");
    if (!update || drawing) return null;
    return <Notice icon={<SyncOutlined />} text={t("update.available")} showLabel={t("update.load")} onShow={() => page.reload()} />;
}
