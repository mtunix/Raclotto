import { Alert, Button } from "antd";
import { useTranslation } from "react-i18next";
import type { IngredientForUserDto } from "../../../api/generated/model";

interface NamesakeNoticeProps {
    there: IngredientForUserDto | null;
    pending: boolean;
    onRefill: (ingredient: IngredientForUserDto) => void;
}

/** Says that the kitchen has an ingredient of this name, which may well be meant; offers one that is unavailable again. */
export function NamesakeNotice({ there, pending, onRefill }: NamesakeNoticeProps) {
    const { t } = useTranslation();

    return (
        <div role="status">
            {there && (
                <Alert
                    type="warning"
                    showIcon
                    role="presentation"
                    title={there.available ? t("kitchen.nameThere", { name: there.name }) : t("kitchen.nameUnavailable", { name: there.name })}
                    description={
                        !there.available && (
                            <Button disabled={pending} onClick={() => onRefill(there)}>
                                {t("ingredient.makeAvailable")}
                            </Button>
                        )
                    }
                />
            )}
        </div>
    );
}
