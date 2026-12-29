import type { CSSProperties } from "react";
import { Cutout } from "./Cutout";
import type { DogLook } from "./acts";
import { CAT_LOOKS, DOG_LOOKS, FOLD } from "./art/cast";
import type { BoxPlan } from "./boxPlan";
import { RANK, castOf } from "./pictures";
import { PUSHED } from "./usePuppets";
import { usePictures } from "./shopContext";

const [HEAD_X, HEAD_Y] = [-20, -8];
const mouthOf = ({ x, scale }: { x: number; scale: number }) => x - 88 * scale;

/** The cat behind the box and its paws over the edge, and what it does with them. `usePuppets` moves them. */
export function Cat({ plan }: { plan: BoxPlan }) {
    const pictures = usePictures();
    const { cat, dog } = castOf(plan);
    const { lid, low, foot, height } = plan;
    const [left, right] = [cat.x - 104 * cat.scale, cat.x + 78 * cat.scale];
    // It lies beside the paw, and flies into the dog's mouth.
    const fly = { "--throw": `${left - 14 - PUSHED - mouthOf(dog)}px`, "--fall": `${height + 40 - lid}px`, transformOrigin: `${left - 14}px ${lid - 9}px` };
    return (
        <>
            <span className="bandit-puppet bandit-cat" data-puppet="cat" style={{ "--away": `${cat.away}px` } as CSSProperties}>
                <span data-puppet="cat-looks">
                    {CAT_LOOKS.map((look) => (
                        <Cutout key={look} job={pictures.cat(look)} rank={look === "you" ? RANK.box : RANK.cast} x={cat.x} y={cat.y} look={look} className="bandit-look" />
                    ))}
                </span>
                <span className="bandit-puppet" data-puppet="hat">
                    <Cutout job={pictures.hat} rank={RANK.later} x={cat.x - 4 * cat.scale} y={cat.y - 50 * cat.scale} />
                </span>
            </span>
            <span className="bandit-paws" style={{ "--away": `${cat.away}px` } as CSSProperties}>
                <span className="bandit-puppet" data-puppet="paw-left"><Cutout job={pictures.paw} rank={RANK.box} x={left} y={lid - 2} /></span>
                <span className="bandit-puppet" data-puppet="paw-right"><Cutout job={pictures.paw} rank={RANK.box} x={right} y={lid - 1} /></span>
            </span>
            {!low && (
                <span className="bandit-reach" style={{ top: lid - 3, height: foot.y - lid, "--reach": `${cat.reach}px` } as CSSProperties}>
                    <span className="bandit-puppet" data-puppet="arm"><Cutout job={pictures.arm} rank={RANK.later} x={right} y={0} /></span>
                </span>
            )}
            <span className="bandit-puppet bandit-flying" data-puppet="cap" style={fly}>
                <Cutout job={pictures.cap} rank={RANK.later} x={left - 14} y={lid - 9} />
            </span>
        </>
    );
}


/** The dachshund before the box, in the pieces it folds and wags with. */
export function Dachshund({ plan }: { plan: BoxPlan }) {
    const pictures = usePictures();
    const { dog: { x, scale, folds } } = castOf(plan);
    const back = x + FOLD.from * scale;
    const y = 24;
    return (
        <div className="bandit-dog" aria-hidden style={{ "--folds": `${folds}px` } as CSSProperties}>
            <span className="bandit-puppet" data-puppet="hips">
                <span data-puppet="tail">
                    {([0, 1] as const).map((wag) => (
                        <Cutout key={wag} job={pictures.tail(wag)} rank={RANK.cast} x={back + folds + 64 * scale} y={y - 12 * scale} look={String(wag)} className="bandit-look" />
                    ))}
                </span>
                <Cutout job={pictures.hips} rank={RANK.box} x={back + folds} y={y} />
            </span>
            <span className="bandit-puppet" data-puppet="folds" style={{ transformOrigin: `${back}px 0` }}>
                <Cutout job={pictures.folds} rank={RANK.box} x={back} y={y} />
            </span>
            <Cutout job={pictures.chest} rank={RANK.box} x={x} y={y} />
            <span data-puppet="dog-looks">
                {DOG_LOOKS.map((look: DogLook) => (
                    <Cutout key={look} job={pictures.dog(look)} rank={look === "wait" ? RANK.box : RANK.cast} x={x + HEAD_X * scale} y={y + HEAD_Y * scale + (look === "nap" ? 10 : 0)} look={look} className="bandit-look" />
                ))}
            </span>
            <span className="bandit-puppet" data-puppet="caught"><Cutout job={pictures.cap} rank={RANK.later} x={mouthOf({ x, scale })} y={y + 4} /></span>
            <Cutout job={pictures.collar} rank={RANK.box} x={x} y={y} />
        </div>
    );
}
