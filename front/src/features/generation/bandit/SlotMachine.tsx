import { type CSSProperties, type ReactNode, type RefObject, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { usePrefersDark } from "../../../AppTheme";
import type { IngredientDto } from "../../../api/generated/model";
import { Confetti } from "./Confetti";
import { Cutout } from "./Cutout";
import { Dusk } from "./Dusk";
import { Lever } from "./Lever";
import { Cat, Dachshund } from "./Puppets";
import { ReelWindow } from "./ReelWindow";
import { capsOf } from "./art/box";
import { openPaintShop } from "./paintShop";
import { RANK, castOf, picturesFor } from "./pictures";
import type { Reel } from "./reelStrips";
import { PaintingContext, usePainted, usePictures } from "./shopContext";
import { useBoxPlan } from "./useBoxPlan";
import { type MachinePhase, usePuppets } from "./usePuppets";
import type { SpinClock } from "./useReels";
import "./bandit.css";

interface SlotMachineProps {
    ref: RefObject<HTMLElement | null>;
    reels: Reel[];
    /** What may be drawn. */
    items: readonly IngredientDto[];
    /** How many reels stand, from the left. */
    standing: number;
    clock: () => SpinClock | undefined;
    phase: MachinePhase;
    /** The machine pays out in gold. */
    golden: boolean;
    /** It throws confetti once it has won. */
    pays: boolean;
    canSpin: boolean;
    /** The lever pulled or the button pushed, which means what the button says. */
    onPush: () => void;
    /** Anywhere on the machine tapped while it spins. */
    onHurry: () => void;
    /** The slip it prints, below the button. */
    children: ReactNode;
}

const [GO, STOP, OFF] = ["#F6BE34", "#B23A26", "#C9BBA0"];

/** The button's words on a card on a card; bare until those are painted. */
function PushButton({ place, phase, disabled, onPush }: { place: CSSProperties; phase: MachinePhase; disabled: boolean; onPush: () => void }) {
    const { t } = useTranslation();
    const pictures = usePictures();
    const label = disabled ? "generate.banditCannotSpin" : phase === "spinning" ? "generate.banditStop" : phase === "won" ? "generate.banditAgain" : "generate.banditSpin";
    const color = disabled ? OFF : phase === "spinning" ? STOP : GO;
    const painted = usePainted(pictures.button(color), RANK.box) !== undefined;
    return (
        <button type="button" disabled={disabled} className="bandit-button" data-painted={painted || undefined} style={place} onClick={onPush}>
            <Cutout job={pictures.card} rank={RANK.box} />
            <span className="bandit-button-face">
                {[GO, STOP].map((card) => <Cutout key={card} job={pictures.button(card)} rank={RANK.box} className={card === color ? "" : "bandit-hidden"} />)}
                {disabled && <Cutout job={pictures.button(OFF)} rank={RANK.box} />}
                <span className="bandit-button-label">{t(label)}</span>
            </span>
        </button>
    );
}

/** The one-armed bandit somebody built from a box: sign, reels, lever and button. It stays where it is, whatever it does. */
export function SlotMachine({ ref, reels, items, standing, clock, phase, golden, pays, canSpin, onPush, onHurry, children }: SlotMachineProps) {
    const { t } = useTranslation();
    const night = usePrefersDark();
    const { plan, measured } = useBoxPlan(ref, reels.length);
    // The pictures of another width or light are of no more use.
    // eslint-disable-next-line @eslint-react/exhaustive-deps -- a new shop for each width and light
    const shop = useMemo(() => (measured ? openPaintShop() : null), [measured, plan.width, night]);
    useEffect(() => () => shop?.close(), [shop]);
    const pictures = useMemo(() => picturesFor(plan, night), [plan, night]);
    // The slip shows these at once when it comes out.
    useEffect(() => pictures.onSlip.forEach((job) => shop?.order(job, RANK.later)), [shop, pictures]);
    const painting = useMemo(() => ({ shop, pictures, width: plan.width }), [shop, pictures, plan.width]);
    const caps = useMemo(() => capsOf(plan, castOf(plan).cat.paws), [plan]);
    const spinning = phase === "spinning";
    useEffect(() => shop?.hush(spinning), [shop, spinning]);
    usePuppets(ref, phase, plan.low, clock);

    const { width, height, lid, sign, left, right, rows, foot, button, lever } = plan;
    const places = rows.flatMap((row) => row.reels);
    const box = (gold: boolean) => (
        <>
            {rows.map((row) => <Cutout key={row.y} job={pictures.row(row, gold)} rank={gold ? RANK.later : RANK.box} y={row.y} />)}
            <Cutout job={pictures.foot(gold)} rank={gold ? RANK.later : RANK.box} y={foot.y} />
            <Cutout job={pictures.sign(caps, gold)} rank={gold ? RANK.later : RANK.box} />
        </>
    );

    return (
        <PaintingContext value={painting}>
            <section
                ref={ref}
                className="bandit"
                data-phase={phase}
                data-wide={plan.wide || undefined}
                data-low={plan.low || undefined}
                aria-label={t("generate.banditMode")}
                style={{ "--cell": `${plan.cell}px`, "--art": `${plan.art}px` } as CSSProperties}
            >
                <div className="bandit-box" style={{ height }}>
                    <div aria-hidden>
                        <Cutout job={pictures.back(false)} rank={RANK.box} />
                        {golden && <Cutout job={pictures.back(true)} rank={RANK.later} />}
                        {night && <Cutout job={pictures.lamp} rank={RANK.box} x={width * 0.155} y={lid - 13} className="bandit-lamp" />}
                        <div className="bandit-board" style={{ left, width: right - left, top: lid, height: height - lid - 2 }}>
                            <span className="bandit-title" style={{ height: sign - 6 }}>Raclotto</span>
                        </div>
                    </div>
                    {/* What the reels show is told as text once they stand; a tap here only hurries them, as the button does. */}
                    <ul className="bandit-reels" aria-hidden onClick={onHurry}>
                        {reels.map((reel, index) => (
                            <ReelWindow
                                // eslint-disable-next-line @eslint-react/no-array-index-key -- a reel is its place in the machine
                                key={index}
                                reel={reel}
                                index={index}
                                place={places[index]}
                                plan={plan}
                                items={items}
                                turning={spinning && index >= standing}
                                stopped={reel.stop !== undefined && (spinning ? index < standing : phase === "won")}
                            />
                        ))}
                    </ul>
                    <div aria-hidden>
                        <div className="bandit-front">
                            {box(false)}
                            {golden && box(true)}
                            <Cutout job={pictures.mount} rank={RANK.box} x={lever.x} y={lever.y} />
                        </div>
                        {places.slice(0, reels.length).map((place, index) => (
                            // eslint-disable-next-line @eslint-react/no-array-index-key -- a frame is around its reel
                            <span key={index} className="bandit-frame" data-shown={reels[index].stop !== undefined && (spinning ? index < standing : phase === "won") || undefined}>
                                <Cutout job={pictures.frame(place)} rank={RANK.cast} x={place.x} y={place.y} />
                            </span>
                        ))}
                        {([0, 1] as const).map((set) => (
                            <Cutout key={set} job={pictures.lights(caps, set)} rank={RANK.lights} className={set ? "bandit-lights bandit-lights-other" : "bandit-lights"} />
                        ))}
                        <Cat plan={plan} />
                        {night && <Dusk plan={plan} lamp={{ x: width * 0.155, y: lid - 13 }} />}
                    </div>
                    <PushButton
                        place={{ left: button.x, top: button.y, width: button.width, height: button.height }}
                        phase={phase}
                        disabled={!canSpin}
                        onPush={onPush}
                    />
                    <Lever place={lever} pulled={spinning} disabled={!canSpin} onPull={onPush} />
                </div>
                {children}
                <Dachshund plan={plan} />
                {phase === "won" && pays && <Confetti plan={plan} />}
            </section>
        </PaintingContext>
    );
}
