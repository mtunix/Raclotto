import { useState } from "react";
import { SyncOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../../AppSlice";
import { Notice } from "../EventDisplay/EventDisplay";
import { useLoadUpdate, useUpdate } from "./update";

/** Says that there is a new version, for whoever stays on their page; it moves nothing under a pan being drawn. */
export function UpdateNotice() {
    const { t } = useTranslation();
    const update = useUpdate();
    const drawing = useAppStore((state) => state.roll === "drawing");
    const [wanted, setWanted] = useState(false);
    // Waits for an upload, or for the server while it restarts.
    useLoadUpdate(update && wanted, { byHand: true, againMs: 1_000 });
    if (!update || drawing) return null;
    return (
        <Notice
            icon={<SyncOutlined />}
            text={t("update.available")}
            showLabel={t("update.load")}
            showing={wanted}
            onShow={() => setWanted(true)}
        />
    );
}
