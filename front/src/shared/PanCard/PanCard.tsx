import type { ReactNode } from "react";
import { Card, Flex, Typography } from "antd";
import { ClockCircleFilled, CopyFilled, CrownFilled, RetweetOutlined, StarFilled, SwapOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { type IngredientDto, IngredientType, type PanDtoHighlightsItem } from "../../api/generated/model";
import { IngredientDisplay } from "../IngredientDisplay/IngredientDisplay";
import type { FrameChoice } from "../../model/cardFrames";
import { formatRating, useLanguage } from "../../lib/language";
import { panFrame } from "./panFrame";
import "./PanCard.css";

const HIGHLIGHT_ICONS: Record<PanDtoHighlightsItem, ReactNode> = {
  top_rated: <StarFilled />,
  ingredient_of_the_hour: <ClockCircleFilled />,
  pan_swap: <SwapOutlined />,
  twin_pan: <CopyFilled />,
  golden_pan: <CrownFilled />,
  sauce_roulette: <RetweetOutlined />,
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

/** The pan's name, one line about it, and what sits in the card's corner (its score, its menu). */
export function PanCardHeader({ title, meta, extra }: { title: ReactNode; meta?: ReactNode; extra?: ReactNode }) {
  return (
    <div className="pan-card-header">
      <div className="pan-card-heading">
        <Typography.Title level={4} className="pan-card-title">
          {title}
        </Typography.Title>
        {meta !== undefined && <div className="pan-card-meta">{meta}</div>}
      </div>
      {extra !== undefined && <div className="pan-card-extra">{extra}</div>}
    </div>
  );
}

/** The pan's average rating, and how many gave it, where there is one. */
export function PanScore({ rating, count }: { rating: number; count?: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  if (rating <= 0) return null;
  return (
    <span className="pan-card-score" title={count === undefined ? undefined : t("recap.ratingCount", { count })}>
      <StarFilled aria-hidden className="pan-card-score-star" />
      {formatRating(rating, language)}
      {count !== undefined && <span className="pan-card-score-count">({count})</span>}
    </span>
  );
}

/** A pan's ingredients as badges, the sauces last and marked as such, or that it has none. */
export function PanCardIngredients({ ingredients }: { ingredients: IngredientDto[] }) {
  const { t } = useTranslation();
  const isSauce = ({ type }: IngredientDto) => type === IngredientType.SAUCE;
  const sorted = [...ingredients.filter((ingredient) => !isSauce(ingredient)), ...ingredients.filter(isSauce)];

  return ingredients.length > 0 ? (
    <Flex wrap gap={6} className="pan-card-ingredients">
      {sorted.map((ingredient) => (
        <IngredientDisplay key={ingredient.id} ingredient={ingredient} variant="badge" showTags={false} showIcon={isSauce(ingredient)} />
      ))}
    </Flex>
  ) : (
    <Typography.Text type="secondary" className="pan-card-empty">
      {t("ingredient.noIngredients")}
    </Typography.Text>
  );
}
