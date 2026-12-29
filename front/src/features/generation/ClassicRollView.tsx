import { Button, Card, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { CountRow } from "./CountStepper";
import { useGetAvailableCounts } from "../../api/generated/endpoints/ingredients/ingredients";
import { countOr } from "./countOr";
import { RollOptions } from "./RollOptions";
import { PanIcon } from "../../shared/icons/DomainIcons";
import "./mainAction.css";
import styles from "./GenerateView/GenerateView.module.css";
import type { RollCount } from "./GenerateView/useClassicRollCounts";
import { useCurrentSession } from "../../shared/currentSession";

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
  const sessionKey = useCurrentSession().key;
  const { data: counts } = useGetAvailableCounts({ session_key: sessionKey });
  const availableFillCount = countOr(counts?.fill_count, fill.total);
  const availableSauceCount = countOr(counts?.sauce_count, sauce.total);
  const totalFillCountFromApi = countOr(counts?.total_fill_count, fill.total);
  const totalSauceCountFromApi = countOr(counts?.total_sauce_count, sauce.total);
  return (
    <Card className={styles.rollPanel} classNames={{ body: styles.rollPanelBody }}>
      <CountRow
        label={t("generate.fills")}
        hint={`${t("generate.available")}: ${availableFillCount} / ${totalFillCountFromApi}`}
        value={fill.count}
        min={0}
        max={availableFillCount}
        onIncrement={fill.increment}
        onDecrement={fill.decrement}
        onChange={fill.change}
      />
      <CountRow
        label={t("generate.sauces")}
        hint={`${t("generate.available")}: ${availableSauceCount} / ${totalSauceCountFromApi}`}
        value={sauce.count}
        min={0}
        max={availableSauceCount}
        onIncrement={sauce.increment}
        onDecrement={sauce.decrement}
        onChange={sauce.change}
      />
      <RollOptions
        sessionKey={sessionKey}
        rollPreparationType={rollPreparationType}
        onRollPreparationTypeChange={setRollPreparationType}
        rollCheese={rollCheese}
        onRollCheeseChange={setRollCheese}
      />
      <div className={`${styles.rollAction} main-action`}>
        <Button type="primary" size="large" block icon={<PanIcon />} onClick={onGenerateClicked} disabled={!canGenerate}>
          {t("generate.generateButton")}
        </Button>
        {!canGenerate && (
          <Typography.Text type="secondary" className={styles.rollActionHint}>
            {t("generate.pickACount")}
          </Typography.Text>
        )}
      </div>
    </Card>
  );
}
