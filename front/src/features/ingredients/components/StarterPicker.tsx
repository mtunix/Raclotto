import { useId, useRef } from "react";
import { Alert, Button, Checkbox, Flex } from "antd";
import { useTranslation } from "react-i18next";
import type { IngredientForUserDto } from "../../../api/generated/model";
import { useChange } from "../../../lib/api/useChange";
import { IngredientArt } from "../../../shared/ingredientArt/IngredientArt";
import { useAvoidsAllergen } from "../../../shared/useAvoidsAllergen";
import { ingredientCatalog } from "../ingredientCatalog";
import { picturedStarter, type Starter, starterGroups, type StarterKey, STARTERS, usedUpStarters } from "../starterList";

interface StarterPickerProps {
    kitchen: IngredientForUserDto[];
    sessionKey: string;
    picked: ReadonlySet<StarterKey>;
    onPick: (keys: StarterKey[], on: boolean) => void;
}

function StarterRow({ starter, on, onPick }: { starter: Starter; on: boolean; onPick: StarterPickerProps["onPick"] }) {
    const { t } = useTranslation();
    const name = t(`starter.${starter.key}`);
    const allergens = starter.contains.map((allergen) => t(`tags.${allergen}`)).join(", ");

    return (
        <li>
            <Checkbox checked={on} onChange={(e) => onPick([starter.key], e.target.checked)} className="starter-row">
                <span className="starter-row-content">
                    <IngredientArt ingredient={picturedStarter(starter, name)} className="starter-row-art" />
                    <span className="starter-row-text">
                        {name}
                        {allergens && (
                            <span className="starter-row-allergens">{t("kitchen.usuallyContains", { allergens })}</span>
                        )}
                    </span>
                </span>
            </Checkbox>
        </li>
    );
}

/** What the list leaves out because the kitchen has it. Of that, what is used up can be made available again. */
function AlreadyThere({ kitchen, sessionKey, left }: { kitchen: IngredientForUserDto[]; sessionKey: string; left: number }) {
    const { t } = useTranslation();
    const { pending, run } = useChange();
    const textRef = useRef<HTMLDivElement>(null);
    const usedUp = usedUpStarters(kitchen);
    const there = STARTERS.length - left - usedUp.length;

    const refill = (ingredient: IngredientForUserDto) =>
        void run(() => ingredientCatalog.refill(sessionKey, ingredient.id), {
            failed: t("ingredient.updateFailed"),
            succeeded: t("kitchen.madeAvailable", { name: ingredient.name }),
        }).then((done) => {
            // Its button is about to go.
            if (done) textRef.current?.focus();
        });

    return (
        <div ref={textRef} tabIndex={-1} className="starter-there">
            {left > 0 && there > 0 && <p>{t("kitchen.alreadyThere", { count: there })}</p>}
            {usedUp.length > 0 && (
                <>
                    <p>{t("kitchen.usedUp")}</p>
                    <Flex wrap gap={8}>
                        {usedUp.map((ingredient) => (
                            <Button
                                key={ingredient.id}
                                disabled={pending}
                                onClick={() => refill(ingredient)}
                                aria-label={t("kitchen.makeAvailableNamed", { name: ingredient.name })}
                            >
                                {ingredient.name}
                            </Button>
                        ))}
                    </Flex>
                </>
            )}
        </div>
    );
}

/** The starter list to tick, each group as a whole too. */
export function StarterPicker({ kitchen, sessionKey, picked, onPick }: StarterPickerProps) {
    const { t } = useTranslation();
    const avoidsAllergen = useAvoidsAllergen();
    const id = useId();
    const groups = starterGroups(kitchen);
    const offered = groups.flatMap(({ starters }) => starters.map(({ key }) => key));
    const alreadyThere = <AlreadyThere kitchen={kitchen} sessionKey={sessionKey} left={offered.length} />;

    if (offered.length === 0) {
        return (
            <>
                <p>{t("kitchen.allThere")}</p>
                {alreadyThere}
            </>
        );
    }

    return (
        <>
            <Alert
                type="info"
                showIcon
                role="presentation"
                title={t("kitchen.suggestionsHint")}
                description={avoidsAllergen && t("kitchen.suggestionsUnchecked")}
            />
            <Flex wrap gap={8}>
                <Button onClick={() => onPick(offered, true)}>{t("kitchen.all")}</Button>
                <Button onClick={() => onPick(offered, false)}>{t("kitchen.none")}</Button>
            </Flex>
            {alreadyThere}
            {groups.map(({ group, starters }) => {
                const ticked = starters.filter(({ key }) => picked.has(key)).length;
                const label = group === "sauces" ? t("ingredient.sauces") : t(`tags.${group}`);
                return (
                    <div key={group} role="group" aria-labelledby={`${id}-${group}`}>
                        <Checkbox
                            checked={ticked === starters.length}
                            indeterminate={ticked > 0 && ticked < starters.length}
                            onChange={(e) => onPick(starters.map(({ key }) => key), e.target.checked)}
                            className="starter-group"
                        >
                            <span id={`${id}-${group}`}>{label}</span>
                        </Checkbox>
                        <ul className="starter-rows">
                            {starters.map((starter) => (
                                <StarterRow key={starter.key} starter={starter} on={picked.has(starter.key)} onPick={onPick} />
                            ))}
                        </ul>
                    </div>
                );
            })}
        </>
    );
}
