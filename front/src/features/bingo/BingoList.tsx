import { CheckOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { BingoCardDto } from "../../api/generated/model";
import { useLanguage } from "../../lib/language";
import { softHyphenated } from "../../shared/softHyphens";
import { cellsInLines, cellState } from "./cells";
import styles from "./BingoList.module.css";

/** The names of a card in full, by the alphabet. */
export function BingoList({ card }: { card: BingoCardDto }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const inLines = cellsInLines(card);
    const named = card.cells
        .flatMap(({ label, ...cell }, index) => (label === null ? [] : [{ ...cell, label, index }]))
        .sort((one, other) => one.label.localeCompare(other.label, language));

    return (
        <ul className={styles.list} aria-label={t("bingo.yourCard")}>
            {named.map((cell) => (
                <li key={cell.index} className={styles.item} data-marked={cell.marked || undefined} data-ran-out={(cell.ran_out && !cell.marked) || undefined}>
                    <span className={styles.box} aria-hidden>{cell.marked && <CheckOutlined />}</span>
                    <span className={styles.name}>{softHyphenated(cell.label)}</span>
                    <span className={styles.state}>{cellState(cell, inLines.has(cell.index), t)}</span>
                </li>
            ))}
        </ul>
    );
}
