import type { CSSProperties } from "react";
import { Button, Modal, Rate, Typography } from "antd";
import { IngredientArt } from "../../shared/ingredientArt/IngredientArt";
import { IngredientDisplay } from "../../shared/IngredientDisplay/IngredientDisplay";
import { displayName } from "../../shared/displayName";
import { PreparationTypeCard } from "./PreparationTypeCard/PreparationTypeCard";
import { CheeseMeter } from "./CheeseMeter";
import { RollMoments } from "./RollMoments";
import type { EventDto, PanDto } from "../../api/generated/model";
import { IngredientType } from "../../api/generated/model";
import { useTranslation } from "react-i18next";
import "./PanResultModal.css";

const { Title, Text } = Typography;

interface PanResultModalProps {
  open: boolean;
  pan: PanDto | null;
  sessionKey: string;
  /** The stars given so far. */
  rating: number;
  onClose: () => void;
  onRating: (rating: number) => void;
  /** Says so in the banner. */
  hasLeveledUp?: boolean;
  /** What the roll set off at the table. */
  events?: EventDto[];
}

/** The rolled pan: what is special about it, the stars to give it and what is in it, one ingredient after another. */
export function PanResultModal({
  open,
  pan,
  sessionKey,
  rating,
  onClose,
  onRating,
  hasLeveledUp = false,
  events,
}: PanResultModalProps) {
  const { t } = useTranslation();
  if (!pan) return null;

  const revealOrder = [
    ...pan.ingredients.filter((i) => i.type === IngredientType.FILL),
    ...pan.ingredients.filter((i) => i.type === IngredientType.SAUCE),
  ];
  const golden = pan.highlights.includes("golden_pan");

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={
        <Button size="large" block onClick={onClose}>
          {t("common.close")}
        </Button>
      }
      width={560}
      className="roll-result-modal"
      classNames={{ body: "roll-result-body", footer: "roll-result-footer" }}
      centered
      closable
    >
      <header className={golden ? "roll-result-hero roll-result-hero-golden" : "roll-result-hero"}>
        <Text className="roll-result-eyebrow">{t("generate.yourPan")}</Text>
        <Title level={2} className="roll-result-name">
          {displayName(pan.name, t)}
        </Title>
        <div className="roll-result-rate">
          <Text className="roll-result-rate-label">{t("generate.rateThisPan")}</Text>
          <Rate value={rating} onChange={onRating} className="roll-result-stars" aria-label={t("common.rate")} />
        </div>
      </header>

      <RollMoments pan={pan} sessionKey={sessionKey} leveledUp={hasLeveledUp} events={events} />

      <section className="roll-result-ingredients" aria-label={t("generate.inThisPan")}>
        {revealOrder.length > 0 ? (
          <ul key={pan.id} className="roll-result-list">
            {revealOrder.map((ingredient, index) => (
              <li key={ingredient.id} style={{ "--turn": index } as CSSProperties}>
                <IngredientArt ingredient={ingredient} className="roll-result-art" />
                <IngredientDisplay ingredient={ingredient} variant="compact" showTags={true} showIcon={false} />
              </li>
            ))}
          </ul>
        ) : (
          <Text type="secondary">{t("ingredient.noIngredients")}</Text>
        )}
      </section>

      {(pan.preparation_type || (pan.rolled_cheese && pan.cheese_level != null)) && (
        <div className="roll-result-extras">
          {pan.preparation_type && <PreparationTypeCard preparationType={pan.preparation_type} />}
          {pan.rolled_cheese && pan.cheese_level != null && <CheeseMeter level={pan.cheese_level} />}
        </div>
      )}
    </Modal>
  );
}
