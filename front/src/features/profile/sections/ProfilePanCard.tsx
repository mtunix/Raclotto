import { Space, Tag, Typography } from "antd";
import { EnvironmentOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { PanDto } from "../../../api/generated/model";
import { displayName } from "../../../shared/displayName";
import { formatDateTime, formatRating, useLanguage } from "../../../lib/language";
import { PanCard, PanCardIngredients } from "../../../shared/PanCard/PanCard";
import { PanActionsMenu } from "../../history/components/PanActionsMenu";

const { Title, Text } = Typography;

/** One of the user's pans in their frame, with the place it was rolled in; its author can delete it from its menu. */
export function ProfilePanCard({ pan }: { pan: PanDto }) {
  const { t } = useTranslation();
  const language = useLanguage();

  return (
    <PanCard author={pan.author} highlights={pan.highlights}>
      <Space orientation="vertical" size="small" className="full-width">
        <div className="pan-card-header">
          <Space orientation="vertical" size={0} className="pan-card-heading">
            <Title level={4} className="pan-card-title">
              {displayName(pan.name, t)}
            </Title>
            <Text type="secondary" className="pan-card-meta">
              <EnvironmentOutlined aria-label={t("profile.place")} /> {pan.session_name} · <time dateTime={pan.timestamp}>{formatDateTime(pan.timestamp, language)}</time>
            </Text>
          </Space>
          {pan.rating > 0 && (
            <div className="pan-card-side">
              <Tag color="gold" className="pan-card-score">
                {formatRating(pan.rating, language)}
              </Tag>
            </div>
          )}
          <PanActionsMenu pan={pan} />
        </div>
        <PanCardIngredients ingredients={pan.ingredients} />
      </Space>
    </PanCard>
  );
}
