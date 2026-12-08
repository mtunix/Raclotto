import { Row, Col, Button } from "antd";
import { useTranslation } from "react-i18next";
import { CountCard } from "./CountStepper";
import { useGetAvailableCounts } from "../../api/generated/endpoints/ingredients/ingredients";
import { useAppStore } from "../../AppSlice";
import { countOr } from "./countOr";
import { RollOptionsCard } from "./RollOptionsCard";
import styles from "./GenerateView/GenerateView.module.css";
import type { RollCount } from "./GenerateView/useClassicRollCounts";

interface ClassicRollViewProps {
  fill: RollCount;
  sauce: RollCount;
  canGenerate: boolean;
  onGenerateClicked: () => void;
  rollPreparationType: boolean;
  setRollPreparationType: (value: boolean) => void;
  rollCheese: boolean;
  setRollCheese: (value: boolean) => void;
}

/** The controls of a classic roll: how many fills and sauces, and whether to roll preparation type and cheese. */
export function ClassicRollView({
  fill,
  sauce,
  canGenerate,
  onGenerateClicked,
  rollPreparationType,
  setRollPreparationType,
  rollCheese,
  setRollCheese,
}: ClassicRollViewProps) {
  const { t } = useTranslation();
  const sessionKey = useAppStore((state) => state.session?.key) ?? "";
  const { data: counts } = useGetAvailableCounts(
    { session_key: sessionKey },
    { swr: { enabled: !!sessionKey } },
  );
  const availableFillCount = countOr(counts?.fill_count, fill.total);
  const availableSauceCount = countOr(counts?.sauce_count, sauce.total);
  const totalFillCountFromApi = countOr(counts?.total_fill_count, fill.total);
  const totalSauceCountFromApi = countOr(counts?.total_sauce_count, sauce.total);
  return (
    <div className={`${styles.flexColumn} ${styles.paddingVertical8}`}>
      <Row gutter={[24, 24]} className="mb-24">
        <Col xs={24} sm={24} md={12}>
          <CountCard
            label={t("ingredient.ingredientCount")}
            hint={`${t("generate.available")}: ${availableFillCount} / ${totalFillCountFromApi}`}
            value={fill.count}
            min={0}
            max={availableFillCount}
            onIncrement={fill.increment}
            onDecrement={fill.decrement}
            onChange={fill.change}
          />
        </Col>
        <Col xs={24} sm={24} md={12}>
          <CountCard
            label={t("ingredient.sauceCount")}
            hint={`${t("generate.available")}: ${availableSauceCount} / ${totalSauceCountFromApi}`}
            value={sauce.count}
            min={0}
            max={availableSauceCount}
            onIncrement={sauce.increment}
            onDecrement={sauce.decrement}
            onChange={sauce.change}
          />
        </Col>
      </Row>
      <RollOptionsCard
        rollPreparationType={rollPreparationType}
        onRollPreparationTypeChange={setRollPreparationType}
        rollCheese={rollCheese}
        onRollCheeseChange={setRollCheese}
      />
      <Row className="mt-24">
        <Col span={24}>
          <Button
            type="primary"
            size="large"
            onClick={onGenerateClicked}
            disabled={!canGenerate}
            className="mt-16"
          >
            {t("generate.generateButton")}
          </Button>
        </Col>
      </Row>
    </div>
  );
}
