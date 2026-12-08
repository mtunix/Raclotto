import { Card, Statistic } from "antd";
import { numberFormatter, useLanguage } from "../../lib/language";
import "./KeyFigures.css";

export interface KeyFigure {
    key: string;
    title: string;
    value: number;
}

/** A few counts side by side in one card, which keeps their labels readable on a phone. */
export function KeyFigures({ figures, className }: { figures: KeyFigure[]; className?: string }) {
    const language = useLanguage();
    return (
        <Card className={className} classNames={{ body: "key-figures" }}>
            {figures.map((figure) => (
                <Statistic
                    key={figure.key}
                    className="key-figure"
                    classNames={{ title: "key-figure-title", content: "key-figure-content" }}
                    title={figure.title}
                    value={figure.value}
                    formatter={numberFormatter(language)}
                />
            ))}
        </Card>
    );
}
