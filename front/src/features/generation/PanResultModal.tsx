import { useEffect, useState } from "react";
import { CrownOutlined, FireOutlined, RiseOutlined, StopOutlined } from "@ant-design/icons";
import { Button, Modal, Rate, Tag, Typography } from "antd";
import { IngredientDisplay } from "../../shared/IngredientDisplay/IngredientDisplay";
import { displayName } from "../../shared/displayName";
import { PreparationTypeCard } from "./PreparationTypeCard/PreparationTypeCard";
import { CheeseSlider } from "./CheeseSlider";
import type { PanDto } from "../../api/generated/model";
import { IngredientType } from "../../api/generated/model";
import { useTranslation } from "react-i18next";
import styles from "./GenerateView/GenerateView.module.css";
import "./PanResultModal.css";

const { Title, Text } = Typography;

interface PanResultModalProps {
  open: boolean;
  pan: PanDto | null;
  /** The stars given so far. */
  rating: number;
  onClose: () => void;
  onRating: (rating: number) => void;
  /** Says so in the banner. */
  hasLeveledUp?: boolean;
  /** Whether the roll asked for cheese; only a strike keeps it from the pan. */
  wantedCheese?: boolean;
}

export function PanResultModal({
  open,
  pan,
  rating,
  onClose,
  onRating,
  hasLeveledUp = false,
  wantedCheese = false,
}: PanResultModalProps) {
  const { t } = useTranslation();
  const [visibleIngredients, setVisibleIngredients] = useState<Set<number>>(
    () => new Set(),
  );
  const showing = open ? pan : null;
  const [revealing, setRevealing] = useState(showing);
  if (revealing !== showing) {
    setRevealing(showing);
    setVisibleIngredients(new Set());
  }
  // Slot-machine style animation for standard view
  useEffect(() => {
    if (open && pan) {
      const fillIngredients = pan.ingredients.filter(
        (i) => i.type === IngredientType.FILL,
      );
      const sauceIngredients = pan.ingredients.filter(
        (i) => i.type === IngredientType.SAUCE,
      );
      const allItems = [...fillIngredients, ...sauceIngredients];

      const timeoutIds: number[] = [];
      allItems.forEach((item, index) => {
        // eslint-disable-next-line @eslint-react/web-api-no-leaked-timeout -- cleared through timeoutIds in the cleanup
        const timeoutId = window.setTimeout(() => {
          setVisibleIngredients((prev) => {
            const next = new Set(prev);
            next.add(item.id);
            return next;
          });
        }, index * 150);
        timeoutIds.push(timeoutId);
      });

      return () => {
        timeoutIds.forEach((id) => clearTimeout(id));
      };
    }
  }, [open, pan]);

  const handleModalClose = () => {
    setVisibleIngredients(new Set());
    onClose();
  };

  if (!pan) return null;

  const golden = pan.highlights.includes("golden_pan");
  const struck = wantedCheese && !pan.rolled_cheese;
  const revealOrder = [
    ...pan.ingredients.filter((i) => i.type === IngredientType.FILL),
    ...pan.ingredients.filter((i) => i.type === IngredientType.SAUCE),
  ];

  return (
    <Modal
      open={open}
      onCancel={handleModalClose}
      footer={
        <Button size="large" block onClick={handleModalClose}>
          {t("common.close")}
        </Button>
      }
      width={560}
      className="roll-result-modal"
      classNames={{ body: "roll-result-body", footer: "roll-result-footer" }}
      centered
      closable
    >
      <header className="roll-result-hero">
        <Text className="roll-result-eyebrow">{t("generate.yourPan")}</Text>
        <Title level={2} className="roll-result-name">
          {displayName(pan.name, t)}
        </Title>
        {(hasLeveledUp || golden || pan.ingredient_of_the_hour || struck) && (
          <div className="roll-result-badges">
            {hasLeveledUp && (
              <Tag color="gold" icon={<RiseOutlined />} variant="filled">
                {t("level.leveledUp")}
              </Tag>
            )}
            {golden && (
              <Tag color="gold" icon={<CrownOutlined />} variant="filled">
                {t("generate.goldenPan")}
              </Tag>
            )}
            {pan.ingredient_of_the_hour && (
              <Tag color="volcano" icon={<FireOutlined />} variant="filled">
                {t("ingredientOfTheHour.inThisPan")}
              </Tag>
            )}
            {struck && (
              <Tag icon={<StopOutlined />} variant="filled">
                {t("generate.cheeseStruck")}
              </Tag>
            )}
          </div>
        )}
        <div className="roll-result-rate">
          <Text className="roll-result-rate-label">{t("generate.rateThisPan")}</Text>
          <Rate value={rating} onChange={onRating} className="roll-result-stars" aria-label={t("common.rate")} />
        </div>
      </header>

      {(pan.preparation_type || (pan.rolled_cheese && pan.cheese_level != null)) && (
        <div className="roll-result-extras">
          {pan.preparation_type && <PreparationTypeCard preparationType={pan.preparation_type} />}
          {pan.rolled_cheese && pan.cheese_level != null && <CheeseSlider cheeseLevel={pan.cheese_level} />}
        </div>
      )}

      <section className="roll-result-ingredients" aria-label={t("generate.inThisPan")}>
        {revealOrder.length > 0 ? (
          <ul className="roll-result-list">
            {revealOrder.map((ingredient) => (
              <li
                key={ingredient.id}
                className={`${styles.slotMachineItem} ${visibleIngredients.has(ingredient.id) ? styles.slotVisible : styles.slotHidden}`}
              >
                <IngredientDisplay ingredient={ingredient} variant="compact" showTags={true} showIcon={true} />
              </li>
            ))}
          </ul>
        ) : (
          <Text type="secondary">{t("ingredient.noIngredients")}</Text>
        )}
      </section>
    </Modal>
  );
}
