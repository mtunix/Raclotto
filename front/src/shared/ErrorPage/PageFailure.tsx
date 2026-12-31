import type { ReactNode } from "react";
import { Button, Result } from "antd";
import { useTranslation } from "react-i18next";
import { createPath, useLocation } from "react-router";
import { useUpdateAtOnce } from "../update/update";
import "./PageFailure.css";

interface PageFailureProps {
    title: ReactNode;
    message: ReactNode;
    /** What else is known about it, for whoever is asked for help. */
    detail?: string;
    /** Loading the page anew would change nothing. */
    final?: boolean;
}

/** What is shown in place of a page that can't be: what happened, and the ways on. */
export function PageFailure({ title, message, detail, final = false }: PageFailureProps) {
    const { t } = useTranslation();
    const location = useLocation();
    // An update is the likely reason, and its page the cure.
    useUpdateAtOnce();
    return (
        <Result
            className="page-failure"
            status={final ? "info" : "warning"}
            title={<h1 className="page-failure-title">{title}</h1>}
            subTitle={<div className="page-failure-message">{message}{detail && <div className="page-failure-detail">{detail}</div>}</div>}
            // Plain links load the app anew, and with it the names of the current files.
            extra={
                <div className="page-failure-ways">
                    {!final && <Button type="primary" size="large" href={createPath(location)}>{t("error.page_not_loaded.reload")}</Button>}
                    {location.pathname !== "/" && <Button type={final ? "primary" : "default"} size="large" href="/">{t("error.to_start")}</Button>}
                </div>
            }
        />
    );
}
