import { useId } from "react";
import { Alert, Button, Checkbox, Flex, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { IngredientArt } from "../../../shared/ingredientArt/IngredientArt";
import { picturedStarter, type Starter, type starterGroups, type StarterKey, STARTERS } from "../starterList";

interface StarterPickerProps {
    groups: ReturnType<typeof starterGroups>;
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
                            <Typography.Text type="secondary" className="starter-row-allergens">
                                {t("kitchen.usuallyContains", { allergens })}
                            </Typography.Text>
                        )}
                    </span>
                </span>
            </Checkbox>
        </li>
    );
}

/** The starter list to tick, each group as a whole too. */
export function StarterPicker({ groups, picked, onPick }: StarterPickerProps) {
    const { t } = useTranslation();
    const id = useId();
    const offered = groups.flatMap(({ starters }) => starters.map(({ key }) => key));
    const there = STARTERS.length - offered.length;

    if (offered.length === 0) return <p>{t("kitchen.allThere")}</p>;

    return (
        <>
            <Alert type="info" showIcon role="presentation" title={t("kitchen.suggestionsHint")} />
            <Flex wrap gap={8}>
                <Button onClick={() => onPick(offered, true)}>{t("kitchen.all")}</Button>
                <Button onClick={() => onPick(offered, false)}>{t("kitchen.none")}</Button>
            </Flex>
            {there > 0 && <Typography.Text type="secondary">{t("kitchen.alreadyThere", { count: there })}</Typography.Text>}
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
