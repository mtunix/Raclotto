import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, ConfigProvider, Flex, type ThemeConfig, theme } from "antd";
import { useTranslation } from "react-i18next";
import { displayName } from "../../../shared/displayName";
import { CheeseMeter } from "../CheeseMeter";
import { PreparationTypeCard } from "../PreparationTypeCard/PreparationTypeCard";
import { RollMoments } from "../RollMoments";
import type { RollSession } from "../rollSession";
import { planBox } from "./boxPlan";
import { labelOf } from "./nameLabel";
import { RANK } from "./pictures";
import { useMachineWidth, usePainted, usePictures } from "./shopContext";
import { Stars } from "./Stars";

// As long as the slip takes to go back in (bandit.css).
const SLIDE_MS = 400;

/** The slip is paper with ink on it, by day and by night. */
const INK: ThemeConfig = {
    algorithm: theme.defaultAlgorithm,
    token: { colorText: "#2A1F14", colorTextSecondary: "#574638", colorPrimary: "#9C3417", colorSuccess: "#3F5A1E", colorBorderSecondary: "#CDBF9F", colorPrimaryBorder: "#B98549" },
};

/** The slip's end, where it was torn off. */
function TornEnd() {
    const painted = usePainted(usePictures().torn, RANK.lights);
    return <span className="bandit-slip-end" style={{ backgroundImage: painted && `url(${painted.url})` }} />;
}

/**
 * The slip the bandit prints under its button, pulled out by the dachshund: the pan it drew, to rate. With the next pull it goes back into the box,
 * but its room stays until the next comes out, so nothing below it moves meanwhile. Screen readers hear a pan once, as it comes out.
 */
export function BanditSlip({ roll }: { roll: RollSession }) {
    const { t } = useTranslation();
    const { state, sessionKey } = roll;
    const result = state.phase === "result" ? state : null;
    const [printed, setPrinted] = useState(result);
    if (result && printed !== result) setPrinted(result);
    const over = state.phase === "idle" || state.phase === "picture";
    const gone = result === null;
    useEffect(() => {
        if (!gone) return;
        const cleared = setTimeout(() => setPrinted(null), SLIDE_MS);
        return () => clearTimeout(cleared);
    }, [gone]);
    // The machine cheers first: with the slip in the same task, a slow phone would drop pictures over it.
    const shown = useDeferredValue(printed);
    // Until the new one is there, what is shown is the one before, which says nothing about these reels.
    const out = shown !== null && shown === result;
    const [room, setRoom] = useState(false);
    if (room ? over : out) setRoom(!room);
    // The session's stars are the new pan's already while the slip before it goes.
    const [stars, setStars] = useState(roll.rating);
    if (out && stars !== roll.rating) setStars(roll.rating);
    const slipRef = useRef<HTMLDivElement>(null);
    // The dachshund pulls it out by as many pixels as it is high, which CSS alone can't tell it.
    useLayoutEffect(() => {
        const slip = slipRef.current;
        if (!slip) return;
        const measure = () => slip.closest<HTMLElement>(".bandit")?.style.setProperty("--slip", `${slip.offsetHeight}px`);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(slip);
        return () => observer.disconnect();
    }, [shown]);
    const pan = shown?.pan;
    const plan = planBox(useMachineWidth(), pan?.ingredients.length ?? 1);
    const cutShort = pan?.ingredients.map(({ name }) => displayName(name, t)).filter((name) => !labelOf(name, plan).whole) ?? [];

    return (
        <ConfigProvider theme={INK}>
            <div className="bandit-slot" data-open={out || undefined} data-held={(room && !over && !out) || undefined}>
                <p role="status" className="bandit-told">
                    {result && `${t("generate.yourPan")}: ${displayName(result.pan.name, t)}. ${t("generate.inThisPan")}: ${result.pan.ingredients.map(({ name }) => displayName(name, t)).join(", ")}`}
                </p>
                {shown && pan && (
                    <Flex ref={slipRef} vertical key={pan.id} className="bandit-slip" data-leaving={!out || undefined} inert={!out}>
                        <h2 className="bandit-slip-name">{displayName(pan.name, t)}</h2>
                        {cutShort.length > 0 && (
                            <ul className="bandit-slip-names">
                                {/* eslint-disable-next-line @eslint-react/no-array-index-key -- two may have the same name, and none moves */}
                                {cutShort.map((name, index) => <li key={index}>{name}</li>)}
                            </ul>
                        )}
                        <RollMoments pan={pan} sessionKey={sessionKey} leveledUp={shown.leveledUp} events={shown.events} />
                        {pan.preparation_type && <PreparationTypeCard preparationType={pan.preparation_type} />}
                        {pan.rolled_cheese && pan.cheese_level !== null && <CheeseMeter level={pan.cheese_level} />}
                        <div className="bandit-slip-rate">
                            <span>{t("generate.rateThisPan")}</span>
                            <Stars value={stars} onChange={roll.rate} />
                        </div>
                        <Button block className="bandit-slip-done" onClick={roll.close}>{t("generate.banditDone")}</Button>
                        <TornEnd />
                    </Flex>
                )}
            </div>
        </ConfigProvider>
    );
}
