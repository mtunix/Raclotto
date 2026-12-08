import type { ReactNode } from "react";
import { Typography } from "antd";
import "./PageHeader.css";

/** The one heading every page starts with, on the page itself: its title, a line below it and its actions. */
export function PageHeader({ title, subtitle, extra }: { title: ReactNode; subtitle?: ReactNode; extra?: ReactNode }) {
    return (
        <header className="page-header">
            <div className="page-header-text">
                <Typography.Title level={1} className="page-header-title">{title}</Typography.Title>
                {subtitle !== undefined && <div className="page-header-subtitle">{subtitle}</div>}
            </div>
            {extra !== undefined && <div className="page-header-extra">{extra}</div>}
        </header>
    );
}
