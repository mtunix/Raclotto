import { useState } from "react";
import { Tabs } from "antd";
import { BanditView } from "../BanditView";
import { rollPan } from "../../../api/generated/endpoints/pans/pans";
import { useListIngredients } from "../../../api/generated/endpoints/ingredients/ingredients";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { useTranslation } from "react-i18next";
import { GenerationAnimation } from "../animations/GenerationAnimation";
import { useRollSession } from "../rollSession";
import styles from "./GenerateView.module.css";
import { RollSessionModals } from "../RollSessionModals";
import { ClassicRollView } from "../ClassicRollView";
import { UncheckedNotice } from "../UncheckedNotice";
import { IngredientOfTheHourCard } from "../../../shared/IngredientOfTheHour/IngredientOfTheHourCard";
import { useClassicRollCounts } from "./useClassicRollCounts";
import { useRollAnimation } from "./useRollAnimation";
import { useCurrentSession } from "../../../shared/currentSession";

export function GenerateView() {
  const { t } = useTranslation();
  const session = useCurrentSession();
  const sessionKey = session.key;
  const [rollPreparationType, setRollPreparationType] = useState(false);
  const [rollCheese, setRollCheese] = useState(false);

  const swr = { onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true };
  const { data: ingredients = [] } = useListIngredients({ session_key: sessionKey }, { swr });
  const counts = useClassicRollCounts(ingredients);

  const panRoll = useRollSession(sessionKey);
  const { state } = panRoll;
  const animation = useRollAnimation(panRoll);
  const availableIngredients = ingredients.filter((i) => i.available && i.applicable !== false);

  function onGenerateClicked() {
    animation.start();
    void panRoll
      .roll(
        () =>
          rollPan(
            {
              num_fill: counts.fill.count,
              num_sauce: counts.sauce.count,
              ...(rollPreparationType ? { roll_prep_type: true } : {}),
              roll_cheese: rollCheese,
            },
            { session_key: sessionKey },
          ),
        { animated: true, failure: "generate.rollFailed" },
      )
      .then((pan) => {
        if (pan) counts.follow(pan);
        else animation.cancel();
      });
  }

  return (
    <>
      {animation.visible && (
        <GenerationAnimation
          ingredients={availableIngredients}
          fading={animation.fading}
          onDurationChange={animation.onDurationChange}
        />
      )}

      <RollSessionModals roll={panRoll} wantedCheese={rollCheese} />

      {(state.phase === "idle" || state.phase === "picture") && (
        <div className={styles.page}>
          <aside className={styles.side}>
            <IngredientOfTheHourCard sessionKey={sessionKey} optIn />
          </aside>
          <div className={styles.main}>
            <UncheckedNotice />
            <Tabs
              defaultActiveKey="classic"
              items={[
                {
                  key: "classic",
                  label: <span className={styles.tabLabel}>{t("generate.classicMode")}</span>,
                  children: (
                    <ClassicRollView
                      fill={counts.fill}
                      sauce={counts.sauce}
                      canGenerate={counts.canRoll}
                      onGenerateClicked={onGenerateClicked}
                      rollPreparationType={rollPreparationType}
                      setRollPreparationType={setRollPreparationType}
                      rollCheese={rollCheese}
                      setRollCheese={setRollCheese}
                    />
                  ),
                },
                {
                  key: "bandit",
                  label: <span className={styles.tabLabel}>{t("generate.banditMode")}</span>,
                  children: (
                    <BanditView
                      ingredients={ingredients}
                      sessionKey={sessionKey}
                      rollPreparationType={rollPreparationType}
                      onRollPreparationTypeChange={setRollPreparationType}
                      rollCheese={rollCheese}
                      onRollCheeseChange={setRollCheese}
                    />
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}
    </>
  );
}
