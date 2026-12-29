import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { PageFailure } from "./PageFailure";

/** A page whose code could not be loaded: offline, or an update has replaced the files this tab knows. */
function PageNotLoaded() {
    const { t } = useTranslation();
    return <PageFailure title={t("error.page_not_loaded.title")} message={t("error.page_not_loaded.message")} />;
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
