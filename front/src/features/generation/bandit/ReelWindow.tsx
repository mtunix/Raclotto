import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { IngredientDto } from "../../../api/generated/model";
import { displayName } from "../../../shared/displayName";
import { Cutout } from "./Cutout";
import type { BoxPlan, Place } from "./boxPlan";
import { widestWord } from "./nameWidth";
import { RANK, SMEARS, SMEAR_SHAPE, foodScale } from "./pictures";
import { shift } from "./reelMotion";
import { cellsOf, type Reel } from "./reelStrips";
import { usePainted, usePictures } from "./shopContext";

interface ReelWindowProps {
    reel: Reel;
    index: number;
    place: Place;
    plan: BoxPlan;
    /** What may be drawn. */
    items: readonly IngredientDto[];
    turning: boolean;
    stopped: boolean;
}

/** By hand, nothing sticks straight. */
const askew = (index: number, cell: number) => `${((((index + 1) * 53 + cell * 29) % 17) - 8) / 5}deg`;

function Cell({ ingredient, plan, tilt }: { ingredient: IngredientDto; plan: BoxPlan; tilt: string }) {
    const { t } = useTranslation();
    const pictures = usePictures();
    const name = displayName(ingredient.name, t);
    return (
        <span className="bandit-cell">
            <span className="bandit-cell-art">
                <Cutout job={pictures.food(ingredient)} rank={RANK.reels} scale={plan.art / 100 / foodScale(plan.wide)} />
            </span>
            <span className="bandit-cell-name" style={{ "--widest": widestWord(name), rotate: tilt } as CSSProperties}>{name}</span>
        </span>
    );
}

function Smear({ items, index, width }: Pick<ReelWindowProps, "items" | "index"> & { width: number }) {
    const pictures = usePictures();
    const painted = usePainted(pictures.smear(items, index % SMEARS), RANK.reels);
    const height = Math.round(width * SMEAR_SHAPE);
    return (
        <div
            data-smear
            className="bandit-smear"
            style={{ top: -height, height: 2 * height, backgroundImage: painted && `url(${painted.url})`, backgroundSize: `${width}px ${height}px` }}
        />
    );
}

export function ReelWindow({ reel, index, place, plan, items, turning, stopped }: ReelWindowProps) {
    const at = reel.stop?.at ?? 1;
    const { x, y, width, height } = place;
    return (
        <li
            className="bandit-reel"
            data-turning={turning || undefined}
            data-stopped={stopped || undefined}
            style={{ left: x, top: y, width, height }}
        >
            <div data-strip className="bandit-strip" style={{ top: (height - plan.cell) / 2 - plan.cell, transform: shift(at, reel.strip.length) }}>
                {cellsOf(reel).map((ingredient, cell) => (
                    // eslint-disable-next-line @eslint-react/no-array-index-key -- a cell is its place on the strip
                    <Cell key={cell} ingredient={ingredient} plan={plan} tilt={askew(index, cell)} />
                ))}
            </div>
            <Smear items={items} index={index} width={width} />
        </li>
    );
}
