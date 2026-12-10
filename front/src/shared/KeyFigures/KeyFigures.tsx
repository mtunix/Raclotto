import { Card, Statistic } from "antd";
import { numberFormatter, useLanguage } from "../../lib/language";
import "./KeyFigures.css";

export interface KeyFigure {
    key: string;
    title: string;
    value: number;
    /** How the number is written, e.g. with one decimal. */
    format?: Intl.NumberFormatOptions;
}

/**
 * A few counts side by side in one card, apart by hairlines, which keeps their labels readable on a
 * phone; more than three wrap into rows of three there.
 */
export function KeyFigures({ figures, className }: { figures: KeyFigure[]; className?: string }) {
    const language = useLanguage();
    return (
        <Card className={className} classNames={{ body: "key-figures" }}>
            <div className="key-figures-grid" style={{ "--key-figures": figures.length } as React.CSSProperties}>
                {figures.map((figure) => (
                    <Statistic
                        key={figure.key}
                        className="key-figure"
                        classNames={{ title: "key-figure-title", content: "key-figure-content" }}
                        title={figure.title}
                        value={figure.value}
                        formatter={numberFormatter(language, figure.format)}
                    />
                ))}
            </div>
        </Card>
    );
}
