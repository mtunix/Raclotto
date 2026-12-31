import { useCallback, useRef, useState, type PointerEvent } from "react";
import { Tabs } from "antd";
import { BanditView } from "../BanditView";
import { rollPan } from "../../../api/generated/endpoints/pans/pans";
import { useListIngredients } from "../../../api/generated/endpoints/ingredients/ingredients";
import { askOnce } from "../../../lib/api/askOnce";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { useTranslation } from "react-i18next";
import { useRollSession } from "../rollSession";
import styles from "./GenerateView.module.css";
import { RollSessionModals } from "../RollSessionModals";
import { ClassicRollView } from "../ClassicRollView";
import { RoundView } from "../RoundView";
import { useTableRound } from "../round";
import { useServedPan } from "../servedPan";
import { UncheckedNotice } from "../UncheckedNotice";
import { AllLeftOutNotice } from "../AllLeftOutNotice";
import { BingoHint } from "../BingoHint";
import { IngredientOfTheHourCard } from "../../../shared/IngredientOfTheHour/IngredientOfTheHourCard";
import { useClassicRollCounts } from "./useClassicRollCounts";
import { RollStage } from "./RollStage";
import { useRollStage } from "./useRollStage";
import { useCurrentSession } from "../../../shared/currentSession";
import { useAuthStore } from "../../../AuthSlice";
import { usePrefersDark } from "../../../AppTheme";
import { canManageSession } from "../../../model/permissions";

export function GenerateView() {
  const { t } = useTranslation();
  const session = useCurrentSession();
  const sessionKey = session.key;
  const [rollPreparationType, setRollPreparationType] = useState(false);
  const [rollCheese, setRollCheese] = useState(false);
  // Kept here: the tabs go away while a result is open.
  const [mode, setMode] = useState("classic");
  const round = useTableRound(sessionKey);
  const managesSession = useAuthStore((auth) => canManageSession(auth.user, session));

  const swr = { onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true };
  const { data: ingredients = [] } = useListIngredients({ session_key: sessionKey }, { swr });
  const counts = useClassicRollCounts(ingredients);

  const panRoll = useRollSession(sessionKey);
  const { state } = panRoll;
  // The bandit has a roll of its own, which goes away with the tabs while this one shows a result.
  const banditBusyRef = useRef(false);
  const onBanditBusyChange = useCallback((busy: boolean) => {
    banditBusyRef.current = busy;
  }, []);
  useServedPan(session, (pan) => !banditBusyRef.current && panRoll.serve(pan));
  const availableIngredients = ingredients.filter((i) => i.available && i.applicable !== false);
  const stage = useRollStage(panRoll, availableIngredients, usePrefersDark());
  const tappedRef = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = ({ clientX: x, clientY: y }: PointerEvent) => {
    tappedRef.current = { x, y };
  };

  function onGenerateClicked() {
    const asked = {
      num_fill: counts.fill.count,
      num_sauce: counts.sauce.count,
      ...(rollPreparationType ? { roll_prep_type: true } : {}),
      roll_cheese: rollCheese,
    };
    stage.start(tappedRef.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 });
    void panRoll
      .roll(
        () => askOnce(["roll", sessionKey, asked], (roll_id) => rollPan({ ...asked, roll_id }, { session_key: sessionKey })),
        { animated: true, failure: "generate.rollFailed" },
      )
      .then((pan) => {
        if (pan) counts.follow(pan);
      });
  }

  return (
    <>
      <RollStage stage={stage} drawn={state.phase === "revealing" || state.phase === "result" ? state.pan.ingredients : []} />

      <RollSessionModals roll={panRoll} />

      {/* Stays until the stage is gone: taking it down on the tap would cost the scene its first frames. */}
      {(state.phase !== "result" || stage.up) && (
        <div className={styles.page} inert={state.phase === "rolling" || state.phase === "revealing"} onPointerDownCapture={onPointerDown}>
          <aside className={styles.side}>
            <IngredientOfTheHourCard sessionKey={sessionKey} optIn />
            <BingoHint />
          </aside>
          <div className={styles.main}>
            <UncheckedNotice />
            <AllLeftOutNotice ingredients={ingredients} />
            <Tabs
              activeKey={mode}
              onChange={setMode}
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
                      onBusyChange={onBanditBusyChange}
                      rollPreparationType={rollPreparationType}
                      onRollPreparationTypeChange={setRollPreparationType}
                      rollCheese={rollCheese}
                      onRollCheeseChange={setRollCheese}
                    />
                  ),
                },
                ...(managesSession
                  ? [
                      {
                        key: "round",
                        label: <span className={styles.tabLabel}>{t("generate.roundMode")}</span>,
                        children: (
                          <RoundView
                            key={sessionKey}
                            round={round}
                            fill={counts.fill}
                            sauce={counts.sauce}
                            canRoll={counts.canRoll}
                            rollPreparationType={rollPreparationType}
                            onRollPreparationTypeChange={setRollPreparationType}
                            rollCheese={rollCheese}
                            onRollCheeseChange={setRollCheese}
                          />
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
      )}
    </>
  );
}
