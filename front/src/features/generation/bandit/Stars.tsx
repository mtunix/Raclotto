import { StarFilled, StarOutlined } from "@ant-design/icons";
import { Rate } from "antd";
import { useTranslation } from "react-i18next";
import { Cutout } from "./Cutout";
import { RANK } from "./pictures";
import { usePainted, usePictures } from "./shopContext";

const HALF = 22;

/** The pan's rating in stars cut from cheese; those not given are only drawn. */
export function Stars({ value, onChange }: { value: number; onChange: (stars: number) => void }) {
    const { t } = useTranslation();
    const { star } = usePictures();
    const painted = usePainted(star(false, 4), RANK.lights) !== undefined;
    return (
        <Rate
            className="bandit-stars"
            value={value}
            onChange={onChange}
            aria-label={t("common.rate")}
            character={({ index = 0, value: given = 0 }) => (
                <span className="bandit-star">
                    {!painted && (given > index ? <StarFilled /> : <StarOutlined />)}
                    <Cutout job={star(false, index)} rank={RANK.lights} x={HALF} y={HALF} className={given > index ? "bandit-hidden" : ""} />
                    <Cutout job={star(true, index)} rank={RANK.lights} x={HALF} y={HALF} className={given > index ? "" : "bandit-hidden"} />
                </span>
            )}
        />
    );
}
