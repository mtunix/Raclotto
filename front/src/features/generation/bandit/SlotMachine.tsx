import type { CSSProperties, ReactNode, RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { IngredientDto } from "../../../api/generated/model";
import { displayName } from "../../../shared/displayName";
import { IngredientArt } from "../../../shared/ingredientArt/IngredientArt";
import { Lever } from "./Lever";
import { shift } from "./reelMotion";
import { cellsOf, type Reel, reelLayout } from "./reelStrips";
import "./bandit.css";

export type MachinePhase = "resting" | "spinning" | "won";

interface SlotMachineProps {
    ref: RefObject<HTMLElement | null>;
    reels: Reel[];
    /** How many reels stand, from the left. */
    standing: number;
    phase: MachinePhase;
    /** The machine pays out in gold. */
    golden: boolean;
    canSpin: boolean;
    /** The lever pulled or the button pushed, which means what the button says. */
    onPush: () => void;
    /** Anywhere on the machine tapped while it spins. */
    onHurry: () => void;
    /** The slip it prints, below the lever. */
    children: ReactNode;
}

/** About how wide the widest word of `text` is, in em of the machine's type. */
function widestWord(text: string): number {
    const widths = text.split(/[\s-]+/).map((word) =>
        [...word].reduce((width, letter) => width + (/[fijlrtI.,']/.test(letter) ? 0.36 : /[mwMW]/.test(letter) ? 0.9 : 0.6), 0));
    return Math.max(1, ...widths);
}

function Cell({ ingredient }: { ingredient: IngredientDto }) {
    const { t } = useTranslation();
    const name = displayName(ingredient.name, t);
    return (
        <span className="bandit-cell">
            <IngredientArt ingredient={ingredient} className="bandit-cell-art" />
            <span className="bandit-cell-name" style={{ "--widest": widestWord(name) } as CSSProperties}>{name}</span>
        </span>
    );
}

function ReelWindow({ reel, turning, stopped }: { reel: Reel; turning: boolean; stopped: boolean }) {
    const at = reel.stop?.at ?? 1;
    return (
        <li className="bandit-reel" data-turning={turning || undefined} data-stopped={stopped || undefined}>
            <div data-strip className="bandit-strip" style={{ transform: shift(at, reel.strip.length) }}>
                {cellsOf(reel).map((ingredient, cell) => (
                    // eslint-disable-next-line @eslint-react/no-array-index-key -- a cell is its place on the strip
                    <Cell key={cell} ingredient={ingredient} />
                ))}
            </div>
            <span className="bandit-streaks" />
        </li>
    );
}

/** The cheese that melts over the machine's front, drawn once and repeated over its width. */
function MeltedCheese() {
    return (
        <svg className="bandit-cheese" aria-hidden focusable="false">
            <defs>
                <pattern id="bandit-cheese" width="180" height="34" patternUnits="userSpaceOnUse">
                    <path
                        className="bandit-cheese-drips"
                        d="M-4 -4V9C6 9 8 12 12 17S20 26 24 17 32 9 42 9 56 10 60 21 72 32 76 20 84 9 96 9 108 10 111 14 119 19 123 13 130 9 140 9 150 11 153 23 163 30 167 18 174 9 184 9V-4Z"
                    />
                </pattern>
            </defs>
            <rect width="100%" height="34" fill="url(#bandit-cheese)" />
        </svg>
    );
}

const DROPS = Array.from({ length: 18 }, (_, drop) => drop);

/** The one-armed bandit: sign, reels, lever and button. It stays where it is, whatever it does. */
export function SlotMachine({ ref, reels, standing, phase, golden, canSpin, onPush, onHurry, children }: SlotMachineProps) {
    const { t } = useTranslation();
    const { narrow, wide, low } = reelLayout(reels.length);
    const spinning = phase === "spinning";
    const label = !canSpin ? "generate.banditCannotSpin" : spinning ? "generate.banditStop" : phase === "won" ? "generate.banditAgain" : "generate.banditSpin";

    return (
        <section ref={ref} className="bandit" data-phase={phase} data-golden={golden || undefined} aria-label={t("generate.banditMode")}>
            <div className="bandit-sign" aria-hidden>
                <span className="bandit-bulbs" />
                <span className="bandit-bulbs bandit-bulbs-other" />
                <span className="bandit-title">Raclotto</span>
            </div>
            <MeltedCheese />
            {/* What the reels show is told as text once they stand; a tap here only hurries them, as the button does. */}
            <div className="bandit-front" aria-hidden onClick={onHurry}>
                <ul
                    className={low ? "bandit-reels bandit-reels-low" : "bandit-reels"}
                    style={{ "--narrow": narrow, "--wide": wide } as CSSProperties}
                >
                    {reels.map((reel, index) => (
                        <ReelWindow
                            // eslint-disable-next-line @eslint-react/no-array-index-key -- a reel is its place in the machine
                            key={index}
                            reel={reel}
                            turning={spinning && index >= standing}
                            stopped={reel.stop !== undefined && (spinning ? index < standing : phase === "won")}
                        />
                    ))}
                </ul>
                <Lever pulled={spinning} disabled={!canSpin} onPull={onPush} />
            </div>
            <button type="button" disabled={!canSpin} className="bandit-button" onClick={onPush}>
                {t(label)}
            </button>
            {children}
            {phase === "won" && (
                <span className="bandit-payout" aria-hidden>
                    {DROPS.map((drop) => (
                        <span key={drop} className="bandit-drop" style={{ "--drop": drop } as CSSProperties} />
                    ))}
                </span>
            )}
        </section>
    );
}
