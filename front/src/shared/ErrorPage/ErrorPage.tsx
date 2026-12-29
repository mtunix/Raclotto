import {isRouteErrorResponse, useRouteError} from "react-router";
import {t} from "i18next";
import {failureMessage} from "../../lib/api/failedRequest";
import {PageFailure} from "./PageFailure";

export class RaclottoError extends Error {
    public title: string;

    constructor(title: string, message: string) {
        super(message);
        this.name = "Raclotto.GenericError";
        this.title = title;
    }
}

export class ApiNoResponseError extends RaclottoError {
    constructor() {
        super(t("error.no_response.title"), t("error.no_response.message"));
        this.name = "Raclotto.ApiNoResponseError";
    }
}

type ErrorPageProps = {
    title?: string,
    message?: string
    error?: RaclottoError
}

/** What the browser or the server said about `error`, in their own words. */
function diagnosticOf(error: unknown): string {
    if (typeof error !== "object" || error === null) return "";
    if ("statusText" in error) return String(error.statusText);
    return "message" in error ? String(error.message) : "";
}

/**
 * Generic error page for when something goes wrong.
 * This page is displayed when an error occurs in the application.
 * It is _usually_ being rendered by the router.
 */
export default function ErrorPage(props: ErrorPageProps) {
    const error: unknown = useRouteError();

    if (isRouteErrorResponse(error) && error.status === 404) {
        return <PageFailure final title={t("error.page_not_found.title")} message={t("error.page_not_found.message")}/>;
    }
    if (error) {
        // A failed request shows what its error code means, never the server's English.
        const detail = failureMessage(error, t, diagnosticOf(error));
        return <PageFailure title={t("error.unexpected.title")} message={t("error.unexpected.message")} detail={detail}/>;
    }
    if (props.title && props.message) {
        const {title, message} = props.error ?? props;
        return <PageFailure title={title} message={message}/>;
    }
    return <PageFailure title={t("error.unknown.title")} message={t("error.unknown.message")}/>;
}
