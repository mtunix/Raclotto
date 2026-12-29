import { useEffect, useState } from "react";
import { Button, Rate } from "antd";
import { useTranslation } from "react-i18next";
import { displayName } from "../../../shared/displayName";
import { CheeseMeter } from "../CheeseMeter";
import { PreparationTypeCard } from "../PreparationTypeCard/PreparationTypeCard";
import { RollMoments } from "../RollMoments";
import type { RollSession } from "../rollSession";
import { fitsReel } from "./reelStrips";

// As long as the slip takes to slide back in (bandit.css).
const SLIDE_MS = 400;

/**
 * The slip the bandit prints under its lever: the pan it drew, to rate. The last one stays, faded, until the next comes out,
 * so nothing below it moves meanwhile. Screen readers hear a pan once, as it comes out.
 */
export function BanditSlip({ roll }: { roll: RollSession }) {
    const { t } = useTranslation();
    const { state, sessionKey } = roll;
    const result = state.phase === "result" ? state : null;
    const [printed, setPrinted] = useState(result);
    if (result && printed !== result) setPrinted(result);
    const over = state.phase === "idle" || state.phase === "picture";
    useEffect(() => {
        if (!over) return;
        const cleared = setTimeout(() => setPrinted(null), SLIDE_MS);
        return () => clearTimeout(cleared);
    }, [over]);
    const pan = printed?.pan;
    const cutShort = pan?.ingredients.map(({ name }) => displayName(name, t)).filter((name) => !fitsReel(name, pan.ingredients.length)) ?? [];

    return (
        <div className="bandit-slot" data-open={(!over && printed !== null) || undefined}>
            <div className="bandit-slip-room">
                <p role="status" className="bandit-told">
                    {result && `${t("generate.yourPan")}: ${displayName(result.pan.name, t)}. ${t("generate.inThisPan")}: ${result.pan.ingredients.map(({ name }) => displayName(name, t)).join(", ")}`}
                </p>
                {printed && pan && (
                    <div key={pan.id} className="bandit-slip" data-old={result === null || undefined} inert={result === null}>
                        <h2 className="bandit-slip-name">{displayName(pan.name, t)}</h2>
                        {cutShort.length > 0 && (
                            <ul className="bandit-slip-names">
                                {/* eslint-disable-next-line @eslint-react/no-array-index-key -- two may have the same name, and none moves */}
                                {cutShort.map((name, index) => <li key={index}>{name}</li>)}
                            </ul>
                        )}
                        <RollMoments pan={pan} sessionKey={sessionKey} leveledUp={printed.leveledUp} events={printed.events} />
                        {pan.preparation_type && <PreparationTypeCard preparationType={pan.preparation_type} />}
                        {pan.rolled_cheese && pan.cheese_level !== null && <CheeseMeter level={pan.cheese_level} />}
                        <div className="bandit-slip-rate">
                            <span>{t("generate.rateThisPan")}</span>
                            <Rate value={roll.rating} onChange={roll.rate} aria-label={t("common.rate")} />
                        </div>
                        <Button block onClick={roll.close}>{t("generate.banditDone")}</Button>
                    </div>
                )}
            </div>
        </div>
    );
}
