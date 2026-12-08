import type { ReactNode } from "react";
import { Button, Card, Col, Row } from "antd";
import { useTranslation } from "react-i18next";
import type { PanDto } from "../../../api/generated/model";
import { ProfilePanCard } from "./ProfilePanCard";
import "../profile.css";
import { LoadingCards } from "../../../shared/Loading/Loading";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { PanIcon } from "../../../shared/icons/DomainIcons";

interface PanHistoryProps {
  pans: PanDto[];
  hasMore: boolean;
  loadMore: () => void;
  loading: boolean;
}

/** The pans the user rolled, newest first, a page at a time. */
export function PanHistory({ pans, hasMore, loadMore, loading }: PanHistoryProps) {
  const { t } = useTranslation();

  let content: ReactNode;
  if (loading && pans.length === 0) {
    content = <LoadingCards count={3} rows={3} />;
  } else if (pans.length === 0) {
    content = (
      <EmptyState compact icon={<PanIcon />} title={t("history.noPans")} />
    );
  } else {
    content = (
      <>
        <Row gutter={[16, 16]}>
          {pans.map((pan) => (
            <Col xs={24} sm={24} md={12} lg={8} key={pan.id}>
              <ProfilePanCard pan={pan} />
            </Col>
          ))}
        </Row>
        {hasMore && (
          <div className="profile-more">
            <Button type="primary" loading={loading} onClick={loadMore} size="large">
              {t("history.loadMore")}
            </Button>
          </div>
        )}
      </>
    );
  }

  return <Card title={t("profile.pansHistory")}>{content}</Card>;
}
