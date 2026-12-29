import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { IngredientDto } from "../../../api/generated/model";
import { IngredientArt } from "../../../shared/ingredientArt/IngredientArt";
import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { PAN_ART } from "../stage/panArt";
import type { RollStage as Stage } from "./useRollStage";
import styles from "./RollStage.module.css";

interface RollStageProps {
  stage: Stage;
  /** The pan's ingredients, once it is known. */
  drawn: IngredientDto[];
}

/** What covers the page while a roll is on: the scene, or the still in its place. A tap anywhere goes on to the result. */
export function RollStage({ stage: { up, fading, skip }, drawn }: RollStageProps) {
  const { t } = useTranslation();
  const canvas = up?.canvas;
  const hold = useCallback((holder: HTMLDivElement | null) => {
    if (holder && canvas) holder.append(canvas);
  }, [canvas]);
  if (!up) return null;
  return (
    <div className={fading ? `${styles.stage} ${styles.fading}` : styles.stage}>
      {canvas ? <div ref={hold} className={styles.scene} aria-hidden /> : <Still drawn={drawn} />}
      <button type="button" className={styles.skip} onClick={fading ? undefined : skip}>
        <span className={styles.hint}>{t("generate.skipScene")}</span>
      </button>
    </div>
  );
}

function Still({ drawn }: { drawn: IngredientDto[] }) {
  return (
    <div className={styles.still} aria-hidden>
      <div className={styles.pan}>
        <svg viewBox="0 0 72 70" focusable="false">
          <Shapes of={PAN_ART.back} />
          <g transform={`translate(0 ${PAN_ART.frontAt})`}>
            <Shapes of={PAN_ART.front} />
          </g>
        </svg>
        <div className={styles.drawn} data-count={drawn.length > 6 ? "many" : "few"}>
          {drawn.map((ingredient) => (
            <IngredientArt key={ingredient.id} ingredient={ingredient} className={styles.piece} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Shapes({ of }: { of: Drawing }) {
  return of.map((shape) => <path key={shape.d} fill="none" strokeLinecap="round" strokeLinejoin="round" {...shape} />);
}
