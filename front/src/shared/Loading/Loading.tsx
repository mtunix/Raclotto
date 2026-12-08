import { Card, Col, Row, Skeleton } from "antd";
import { useTranslation } from "react-i18next";
import "./Loading.css";

/** Grey lines where content will be, inside a surface that is already there; announced as loading. */
export function LoadingBlock({ rows = 3 }: { rows?: number }) {
    const { t } = useTranslation();
    return (
        <div role="status" aria-label={t("common.loading")}>
            <Skeleton active paragraph={{ rows }} />
        </div>
    );
}

/** Cards of grey lines in the grid the loaded cards will fill. */
export function LoadingCards({ count = 3, rows = 3 }: { count?: number; rows?: number }) {
    const { t } = useTranslation();
    return (
        <Row gutter={[16, 16]} role="status" aria-label={t("common.loading")}>
            {Array.from({ length: count }, (_, index) => (
                <Col key={index} xs={24} md={12} lg={8}>
                    <Card>
                        <Skeleton active paragraph={{ rows }} />
                    </Card>
                </Col>
            ))}
        </Row>
    );
}

/** A whole page while it loads: its header and a card. */
export function LoadingPage() {
    const { t } = useTranslation();
    return (
        <div className="loading-page" role="status" aria-label={t("common.loading")}>
            <Skeleton.Input active size="large" className="loading-page-title" />
            <Card>
                <Skeleton active paragraph={{ rows: 4 }} />
            </Card>
        </div>
    );
}
