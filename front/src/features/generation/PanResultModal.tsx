import { useEffect, useState } from "react";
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
import { whenIdle } from "../../lib/whenIdle";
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

/**
 * The rolled pan: what is special about it, the stars to give it and what is in it. The empty dialog is mounted, unseen,
 * once the page is idle: its first mount takes longer than anything else in a roll, and would freeze the end of the scene.
 */
export function PanResultModal({
  open,
  pan: given,
  sessionKey,
  rating,
  onClose,
  onRating,
  hasLeveledUp = false,
  events,
}: PanResultModalProps) {
  const { t } = useTranslation();
  const [idle, setIdle] = useState(false);
  useEffect(() => whenIdle(() => setIdle(true)), []);
  // Kept while the dialog closes, and until the next pan.
  const [last, setLast] = useState(given);
  if (given && given !== last) setLast(given);
  const pan = given ?? last;
  if (!pan && !idle) return null;

  const inOrder = [
    ...(pan?.ingredients.filter((i) => i.type === IngredientType.FILL) ?? []),
    ...(pan?.ingredients.filter((i) => i.type === IngredientType.SAUCE) ?? []),
  ];
  const golden = pan?.highlights.includes("golden_pan");

  return (
    <Modal
      open={open && given !== null}
      forceRender
      // antd's zoom would measure the dialog first, and with it lay out the whole page in the middle of the roll.
      transitionName=""
      maskTransitionName=""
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
          {pan && displayName(pan.name, t)}
        </Title>
        <div className="roll-result-rate">
          <Text className="roll-result-rate-label">{t("generate.rateThisPan")}</Text>
          <Rate value={rating} onChange={onRating} className="roll-result-stars" aria-label={t("common.rate")} />
        </div>
      </header>

      {pan && <RollMoments pan={pan} sessionKey={sessionKey} leveledUp={hasLeveledUp} events={events} />}

      <section className="roll-result-ingredients" aria-label={t("generate.inThisPan")}>
        {inOrder.length > 0 ? (
          <ul className="roll-result-list">
            {inOrder.map((ingredient) => (
              <li key={ingredient.id}>
                <IngredientArt ingredient={ingredient} className="roll-result-art" />
                <IngredientDisplay ingredient={ingredient} variant="compact" showTags={true} showIcon={false} />
              </li>
            ))}
          </ul>
        ) : (
          <Text type="secondary">{t("ingredient.noIngredients")}</Text>
        )}
      </section>

      {pan && (pan.preparation_type || (pan.rolled_cheese && pan.cheese_level != null)) && (
        <div className="roll-result-extras">
          {pan.preparation_type && <PreparationTypeCard preparationType={pan.preparation_type} />}
          {pan.rolled_cheese && pan.cheese_level != null && <CheeseMeter level={pan.cheese_level} />}
        </div>
      )}
    </Modal>
  );
}
