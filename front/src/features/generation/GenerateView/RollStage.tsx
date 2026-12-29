import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { IngredientDto } from "../../../api/generated/model";
import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { drawingOf } from "../../../shared/ingredientArt/ingredientArt";
import { PaperPicture } from "../../../shared/ingredientArt/PaperPicture";
import { put } from "../../../shared/ingredientArt/shapes";
import { PAN, PAN_UNIT, PIECE, seat } from "../stage/panArt";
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
      <PaperPicture drawing={filled(drawn)} className={styles.pan} />
    </div>
  );
}

/** The pan's middle in the picture, and how much smaller it is than drawn, so that it fits with its handle. */
const [MIDDLE_X, MIDDLE_Y, SMALLER] = [50, 31.5, 0.38];

/** The pan with what lies in it as one drawing. */
function filled(drawn: IngredientDto[]): Drawing {
  const toPan = SMALLER / PAN_UNIT;
  return [
    ...put(PAN(), MIDDLE_X, MIDDLE_Y, SMALLER),
    ...drawn.flatMap((ingredient, index) => {
      const { x, y, scale, turn } = seat(index, drawn.length);
      return put(put(drawingOf(ingredient), -50, -50), MIDDLE_X + x * toPan, MIDDLE_Y + y * toPan, (scale * PIECE * toPan) / 100, (turn * 180) / Math.PI);
    }),
  ];
}
