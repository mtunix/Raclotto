import { Button, Card, Flex } from "antd";
import { FormOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { IngredientArt } from "../../../shared/ingredientArt/IngredientArt";
import { picturedStarter, type StarterKey, STARTERS } from "../starterList";
import type { SeveralSource } from "./AddSeveralModal";

const SHOWN: readonly StarterKey[] = ["potatoes", "racletteCheese", "peppers", "bacon", "ketchup"];

/** The first step in a new session, whose kitchen has nothing in it yet. */
export function EmptyKitchen({ onAdd }: { onAdd: (source: SeveralSource) => void }) {
    const { t } = useTranslation();

    return (
        <Card variant="borderless" className="mb-16" classNames={{ body: "kitchen-new" }}>
            <div className="kitchen-new-art" aria-hidden>
                {STARTERS.filter(({ key }) => SHOWN.includes(key)).map((starter) => (
                    <IngredientArt key={starter.key} ingredient={picturedStarter(starter, t(`starter.${starter.key}`))} />
                ))}
            </div>
            <h2 className="kitchen-new-title">{t("kitchen.emptyTitle")}</h2>
            <p className="kitchen-new-text">{t("kitchen.emptyText")}</p>
            <Flex wrap justify="center" gap={8}>
                <Button type="primary" size="large" icon={<UnorderedListOutlined aria-hidden />} onClick={() => onAdd("suggestions")}>
                    {t("kitchen.fromSuggestions")}
                </Button>
                <Button size="large" icon={<FormOutlined aria-hidden />} onClick={() => onAdd("names")}>
                    {t("kitchen.fromList")}
                </Button>
            </Flex>
        </Card>
    );
}
