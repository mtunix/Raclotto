import type { ComponentType } from "react";
import { Button, Result } from "antd";
import { useTranslation } from "react-i18next";
import { createPath, useLocation } from "react-router";

/** A page whose code could not be loaded: offline, or an update has replaced the files this tab knows. */
function PageNotLoaded() {
    const { t } = useTranslation();
    const location = useLocation();
    return (
        <Result
            status="warning"
            title={t("error.page_not_loaded.title")}
            subTitle={t("error.page_not_loaded.message")}
            // A plain link loads the app anew, and with it the names of the current files.
            extra={<Button type="primary" size="large" href={createPath(location)}>{t("error.page_not_loaded.reload")}</Button>}
        />
    );
}

/**
 * A route's `lazy`, for a page that is loaded when first opened. It never rejects: React Router renders
 * nothing at all for a route whose `lazy` failed, not even its `errorElement`.
 */
export function lazyPage(load: () => Promise<ComponentType>) {
    return {
        Component: () =>
            load().catch((error: unknown): ComponentType => {
                console.error("Failed to load a page:", error);
                return PageNotLoaded;
            }),
    };
}
