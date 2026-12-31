import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
    FireOutlined,
    MoonOutlined,
    RiseOutlined,
    StarOutlined,
    TeamOutlined,
    ThunderboltOutlined,
    TrophyOutlined,
} from "@ant-design/icons";
import { BingoIcon, IngredientIcon, PanIcon } from "../icons/DomainIcons";

// Each step is rules.<key>Title and rules.<key>Body, and takes its colour from .rules-step-<key>.
const STEPS: { key: string; icon: ReactNode }[] = [
    { key: "join", icon: <TeamOutlined /> },
    { key: "roll", icon: <IngredientIcon /> },
    { key: "rate", icon: <StarOutlined /> },
    { key: "xp", icon: <ThunderboltOutlined /> },
    { key: "levels", icon: <RiseOutlined /> },
    { key: "achievements", icon: <TrophyOutlined /> },
    { key: "events", icon: <FireOutlined /> },
    { key: "bingo", icon: <BingoIcon /> },
    { key: "end", icon: <MoonOutlined /> },
];

/** How a Raclotto evening works, from joining a session to its recap. */
export function RulesContent() {
    const { t } = useTranslation();
    return (
        <div className="rules">
            <div className="rules-hero">
                <span className="rules-hero-mark" aria-hidden>
                    <PanIcon />
                </span>
                <p className="rules-hero-text">{t("rules.intro")}</p>
            </div>
            <ol className="rules-steps">
                {STEPS.map(({ key, icon }, index) => (
                    <li key={key} className={`rules-step rules-step-${key}`}>
                        <span className="rules-step-mark" aria-hidden>
                            {icon}
                            <span className="rules-step-number">{index + 1}</span>
                        </span>
                        <div>
                            <h3 className="rules-step-title">{t(`rules.${key}Title`)}</h3>
                            <p className="rules-step-body">{t(`rules.${key}Body`)}</p>
                        </div>
                    </li>
                ))}
            </ol>
        </div>
    );
}
