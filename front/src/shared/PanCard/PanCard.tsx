import type { ReactNode } from "react";
import { Card, Space, Typography } from "antd";
import { ClockCircleFilled, CopyFilled, StarFilled, SwapOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { IngredientDto, PanDtoHighlightsItem } from "../../api/generated/model";
import { IngredientDisplay } from "../IngredientDisplay/IngredientDisplay";
import type { FrameChoice } from "../../model/cardFrames";
import { panFrame } from "./panFrame";
import "./PanCard.css";

const HIGHLIGHT_ICONS: Record<PanDtoHighlightsItem, ReactNode> = {
  top_rated: <StarFilled />,
  ingredient_of_the_hour: <ClockCircleFilled />,
  pan_swap: <SwapOutlined />,
  twin_pan: <CopyFilled />,
};

interface PanCardProps {
  author: FrameChoice | null;
  highlights?: PanDtoHighlightsItem[];
  children: ReactNode;
}

/** A pan's card in its author's frame, with what makes the pan stand out on its top edge. */
export function PanCard({ author, highlights = [], children }: PanCardProps) {
  const { t } = useTranslation();
  const frame = panFrame(author);

  return (
    <Card className={`pan-card ${frame.className}`} style={frame.style} classNames={{ body: "pan-card-body" }}>
      <span className="pan-frame-accent" style={frame.accent} />
      {highlights.length > 0 && (
        <ul className="pan-card-highlights" aria-label={t("panCard.highlights")}>
          {highlights.map((highlight) => (
            <li key={highlight} className={`pan-card-highlight pan-card-highlight-${highlight.replaceAll("_", "-")}`}>
              {HIGHLIGHT_ICONS[highlight]}
              <span>{t(`panCard.highlight.${highlight}`)}</span>
            </li>
          ))}
        </ul>
      )}
      {children}
    </Card>
  );
}

/** A pan's ingredients as badges, or that it has none. */
export function PanCardIngredients({ ingredients }: { ingredients: IngredientDto[] }) {
  const { t } = useTranslation();

  return ingredients.length > 0 ? (
    <Space wrap size="small">
      {ingredients.map((ingredient) => (
        <IngredientDisplay key={ingredient.id} ingredient={ingredient} variant="badge" showTags={false} showIcon={true} />
      ))}
    </Space>
  ) : (
    <Typography.Text type="secondary" className="pan-card-empty">
      {t("ingredient.noIngredients")}
    </Typography.Text>
  );
}
