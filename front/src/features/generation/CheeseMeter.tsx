import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { BrandDie } from "../../shared/BrandLogo/BrandLogo";
import "./CheeseMeter.css";

const MOST = 9;

/** How much cheese was rolled, from 0 to 9: the die swings along the bar until it settles. */
export function CheeseMeter({ level }: { level: number }) {
    const { t } = useTranslation();
    const label = t("generate.cheeseLevel");
    return (
        <div className="cheese-meter">
            <div className="cheese-meter-text">
                <span className="cheese-meter-label">{label}</span>
                <strong>{t("generate.cheeseLevelOf", { level })}</strong>
            </div>
            <div
                key={level}
                role="meter"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={MOST}
                aria-valuenow={level}
                className="cheese-meter-bar"
                style={{ "--level": level / MOST } as CSSProperties}
            >
                <span className="cheese-meter-fill" />
                <span className="cheese-meter-way">
                    <BrandDie width={26} className="cheese-meter-die" />
                </span>
            </div>
        </div>
    );
}
