import { type ComponentType, useState } from "react";
import { useTranslation } from "react-i18next";
import { getHealth, useGetHealth } from "../../api/generated/endpoints/health/health";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { LoadingPage } from "../Loading/Loading";
import { updateAwaits, useUpdateAtOnce } from "../update/update";
import { PageFailure } from "./PageFailure";

/**
 * A page whose code could not be loaded: an update has replaced the files this tab knows, which loads it anew at once, or
 * the server can't be reached, and then this asks until it can.
 */
function PageNotLoaded() {
    const { t } = useTranslation();
    const [updating] = useState(updateAwaits);
    useUpdateAtOnce();
    useGetHealth({ swr: { onErrorRetry, refreshInterval: 5_000 } });
    if (updating) return <LoadingPage />;
    return <PageFailure title={t("error.page_not_loaded.title")} message={t("error.page_not_loaded.message")} />;
}

/**
 * A route's `lazy`, for a page that is loaded when first opened. It never rejects: React Router renders
 * nothing at all for a route whose `lazy` failed, not even its `errorElement`.
 */
export function lazyPage(load: () => Promise<ComponentType>) {
    return {
        Component: () =>
            load().catch(async (error: unknown): Promise<ComponentType> => {
                console.error("Failed to load a page:", error);
                // Its answer names the server's build. The update is loaded by the page, once the address is the new one.
                await getHealth().catch(() => undefined);
                return PageNotLoaded;
            }),
    };
}
