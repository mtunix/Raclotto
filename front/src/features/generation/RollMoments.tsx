import type { ReactNode } from "react";
import { CrownFilled, FireFilled, RiseOutlined, StopOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { EventDto, PanDto } from "../../api/generated/model";
import { displayName } from "../../shared/displayName";
import { eventIcon, eventMessage } from "../../shared/EventDisplay/eventKinds";
import { IngredientArt } from "../../shared/ingredientArt/IngredientArt";
import { useIngredientOfTheHour } from "../../shared/IngredientOfTheHour/IngredientOfTheHourCard";
import "./RollMoments.css";

interface RollMomentsProps {
    pan: PanDto;
    sessionKey: string;
    leveledUp: boolean;
    /** What the roll set off at the table. */
    events?: EventDto[];
}

/** The ingredient of the hour in the pan; undefined where it can't be told, as when this very roll picked the next one. */
function useDrawnOfTheHour({ pan, sessionKey, events = [] }: Omit<RollMomentsProps, "leveledUp">) {
    const { data } = useIngredientOfTheHour(pan.ingredient_of_the_hour ? sessionKey : "");
    if (events.some(({ event_type }) => event_type === "ingredient_of_the_hour")) return undefined;
    return pan.ingredients.find(({ id }) => id === data?.ingredient?.id);
}

/** What a pan is besides its ingredients: golden, with the ingredient of the hour, a level reached, what it set off at the table. */
export function RollMoments({ leveledUp, ...rolled }: RollMomentsProps) {
    const { t } = useTranslation();
    const { pan, events = [] } = rolled;
    const ofTheHour = useDrawnOfTheHour(rolled);
    const level = pan.reached_level;

    const moments: [kind: string, picture: ReactNode, text: string][] = [];
    if (pan.highlights.includes("golden_pan")) moments.push(["golden", <CrownFilled key="crown" />, t("generate.goldenPan")]);
    if (pan.ingredient_of_the_hour) {
        moments.push(ofTheHour
            ? ["hour", <IngredientArt key="art" ingredient={ofTheHour} />, t("ingredientOfTheHour.drawn", { ingredient: displayName(ofTheHour.name, t) })]
            : ["hour", <FireFilled key="fire" />, t("ingredientOfTheHour.inThisPan")]);
    }
    if (leveledUp) {
        const reached = level ? ` ${t(level.name, { defaultValue: level.name })}` : "";
        moments.push(["level", <RiseOutlined key="rise" />, t("level.leveledUp") + reached]);
    }
    if (pan.cheese_on_strike) moments.push(["strike", <StopOutlined key="stop" />, t("generate.cheeseStruck")]);

    return (
        <>
            {moments.length > 0 && (
                <ul className="roll-moments">
                    {moments.map(([kind, picture, text]) => (
                        <li key={kind} className={`roll-moment roll-moment-${kind}`}>
                            <span className="roll-moment-picture" aria-hidden>{picture}</span>
                            <span>{text}</span>
                        </li>
                    ))}
                </ul>
            )}
            {events.length > 0 && (
                <section className="roll-events">
                    <h3 className="roll-events-title">{t("generate.setOff")}</h3>
                    <ul className="roll-events-list">
                        {events.map((event) => (
                            <li key={event.id}>
                                <span className="roll-event-icon" aria-hidden>{eventIcon(event)}</span>
                                <span>{eventMessage(event, t)}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </>
    );
}
