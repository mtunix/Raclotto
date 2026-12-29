import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { IngredientDto } from "../../../api/generated/model";
import { type Drawing, GRID } from "../../../shared/ingredientArt/drawing";
import { drawingOf } from "../../../shared/ingredientArt/ingredientArt";
import { PAN_ART, PAN_MIDDLE, PIECE, seat } from "../stage/panArt";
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
      <svg viewBox="0 0 72 70" className={styles.pan} focusable="false">
        <Shapes of={PAN_ART.back} />
        <g key={drawn.length} className={styles.drawn}>
          {drawn.map((ingredient, index) => (
            <g key={ingredient.id} transform={seated(index, drawn.length)}>
              <Shapes of={drawingOf(ingredient)} />
            </g>
          ))}
        </g>
        <g transform={`translate(0 ${PAN_ART.frontAt})`}>
          <Shapes of={PAN_ART.front} />
        </g>
      </svg>
    </div>
  );
}

function seated(index: number, count: number): string {
  const { x, y, scale, turn } = seat(index, count);
  const middle = GRID / 2;
  return `translate(${PAN_MIDDLE.x + x} ${PAN_MIDDLE.y + y}) rotate(${(turn * 180) / Math.PI}) scale(${(scale * PIECE) / GRID}) translate(${-middle} ${-middle})`;
}

function Shapes({ of }: { of: Drawing }) {
  return of.map((shape, index) => (
    // eslint-disable-next-line @eslint-react/no-array-index-key -- a shape is its place in the drawing
    <path key={index} fill="none" strokeLinecap="round" strokeLinejoin="round" {...shape} />
  ));
}
