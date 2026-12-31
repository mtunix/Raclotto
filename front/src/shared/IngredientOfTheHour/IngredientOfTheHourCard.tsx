import { Card, Flex, Switch, Tag, Typography } from "antd";
import { FireOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useGetIngredientOfTheHour } from "../../api/generated/endpoints/events/events";
import type { IngredientOfTheHourDto } from "../../api/generated/model";
import { useAuthStore } from "../../AuthSlice";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { useChange } from "../../lib/api/useChange";
import { formatNumber, formatTime, useLanguage } from "../../lib/language";
import { displayName } from "../displayName";
import { useHeldBack } from "../heldBack";
import { myAccount } from "../myAccount";
import "./IngredientOfTheHourCard.css";

const ignore = () => {};

/** The session's ingredient of the hour; it changes with the first roll after its hour, so it is polled. */
export function useIngredientOfTheHour(sessionKey: string, onSuccess: (hour: IngredientOfTheHourDto) => void = ignore) {
    return useGetIngredientOfTheHour({ session_key: sessionKey }, {
        swr: { enabled: !!sessionKey, onErrorRetry, refreshInterval: 30000, revalidateOnFocus: true, onSuccess },
    });
}

/** Whether every pan the signed-in user rolls gets the ingredient of the hour; saved on their profile. */
function AlwaysAddSwitch() {
    const { t } = useTranslation();
    const user = useAuthStore((state) => state.user);
    const { pending: saving, run } = useChange();

    function onChange(checked: boolean) {
        void run(() => myAccount.update({ add_ingredient_of_the_hour: checked }), { failed: t("common.saveFailed") });
    }

    return (
        // A label, so the text toggles the switch too: a target a finger can hit.
        <Flex component="label" align="center" justify="space-between" gap={12} className="ingredient-of-the-hour-switch">
            <Typography.Text>{t("ingredientOfTheHour.alwaysAdd")}</Typography.Text>
            <Switch
                checked={user?.add_ingredient_of_the_hour ?? false}
                onChange={onChange}
                loading={saving}
                disabled={!user}
                aria-label={t("ingredientOfTheHour.alwaysAdd")}
            />
        </Flex>
    );
}

const newsIn = ({ chosen_at }: IngredientOfTheHourDto) => (chosen_at === null ? [] : [chosen_at]);

interface IngredientOfTheHourCardProps {
    sessionKey: string;
    optIn?: boolean;
    /**
     * On a screen the table looks at: tells of a new one only once the phone that rolled it did, and never whether the
     * one who is signed in there may or wants to eat it.
     */
    onBigScreen?: boolean;
}

export function IngredientOfTheHourCard({ sessionKey, optIn = false, onBigScreen = false }: IngredientOfTheHourCardProps) {
    const { t } = useTranslation();
    const language = useLanguage();
    const { answered, held } = useHeldBack(sessionKey, newsIn);
    const { data: latest } = useIngredientOfTheHour(sessionKey, onBigScreen ? answered : undefined);
    const data = onBigScreen ? held(latest) : latest;
    if (!data) return null;
    const { ingredient, chosen_at, bonus_xp } = data;
    const reasonAgainst = ingredient?.left_out
        ? t("ingredient.leftOut")
        : ingredient?.awaits_check
          ? t("ingredient.unchecked")
          : t("ingredient.nonApplicable");

    return (
        <Card className="ingredient-of-the-hour" classNames={{ body: "ingredient-of-the-hour-body" }}>
            <Flex align="center" gap={16} wrap="wrap">
                <span className="ingredient-of-the-hour-icon" aria-hidden>
                    <FireOutlined />
                </span>
                <Flex vertical className="ingredient-of-the-hour-text">
                    <Typography.Text type="secondary" className="ingredient-of-the-hour-label">
                        {t("ingredientOfTheHour.title")}
                        {chosen_at && ` · ${t("ingredientOfTheHour.since", { time: formatTime(chosen_at, language) })}`}
                    </Typography.Text>
                    {ingredient ? (
                        <Flex align="center" gap={8} wrap="wrap">
                            <span className="ingredient-of-the-hour-name">{displayName(ingredient.name, t)}</span>
                            <Tag color="gold">+{formatNumber(bonus_xp, language)} XP</Tag>
                            {!onBigScreen && !ingredient.applicable && <Tag>{reasonAgainst}</Tag>}
                        </Flex>
                    ) : (
                        <Typography.Text>{t("ingredientOfTheHour.none")}</Typography.Text>
                    )}
                </Flex>
            </Flex>
            {optIn && <AlwaysAddSwitch />}
        </Card>
    );
}
