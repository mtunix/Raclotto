import { type CSSProperties, type KeyboardEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BingoCardDto } from "../../api/generated/model";
import { PanIcon } from "../../shared/icons/DomainIcons";
import { BrokenName } from "./BrokenName";
import { cellAfter, cellsInLines, cellText, middleOf } from "./cells";
import { Stamp } from "./Stamp";
import styles from "./BingoCard.module.css";

/**
 * A card as it lies on the table. Its cells have little room, so a tap says a cell's whole name below. It remembers a cell
 * by its place, so a card of another game needs a `key` of its own.
 */
export function BingoCard({ card }: { card: BingoCardDto }) {
    const { t } = useTranslation();
    const { size } = card;
    const rows = Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => row * size + column));
    const gridRef = useRef<HTMLDivElement>(null);
    // One stop for the Tab key; the arrow keys lead on.
    const [current, setCurrent] = useState(() => middleOf(size));
    const [read, setRead] = useState<number>();
    const inLines = cellsInLines(card);
    const textOf = (cell: number) => cellText(card.cells[cell], inLines.has(cell), t);

    function onKeyDown(event: KeyboardEvent) {
        const next = cellAfter(current, event.key, size);
        if (next === undefined) return;
        event.preventDefault();
        setCurrent(next);
        gridRef.current?.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus();
    }

    function onTap(cell: number) {
        setCurrent(cell);
        setRead(cell === read ? undefined : cell);
    }

    return (
        <div className={styles.sheet} data-size={size} style={{ "--size": size } as CSSProperties}>
            <div className={styles.heading} aria-hidden>
                {[..."BINGO"].map((letter) => <span key={letter}>{letter}</span>)}
            </div>
            <div ref={gridRef} role="grid" aria-label={t("bingo.yourCard")} className={styles.grid}>
                {rows.map((row) => (
                    <div key={row[0]} role="row" className={styles.row}>
                        {row.map((cell) => {
                            const { label, marked, ran_out } = card.cells[cell];
                            return (
                                <div key={cell} role="gridcell" className={styles.place}>
                                    <button
                                        type="button"
                                        className={styles.cell}
                                        data-cell={cell}
                                        data-marked={marked || undefined}
                                        data-ran-out={(ran_out && !marked) || undefined}
                                        data-in-line={inLines.has(cell) || undefined}
                                        data-read={read === cell || undefined}
                                        aria-label={textOf(cell)}
                                        tabIndex={cell === current ? 0 : -1}
                                        onClick={() => onTap(cell)}
                                        onKeyDown={onKeyDown}
                                    >
                                        {marked && <Stamp cell={cell} />}
                                        <span className={styles.name}>
                                            {label === null ? <><PanIcon className={styles.pan} />{t("bingo.free")}</> : <BrokenName name={label} />}
                                        </span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
            <p className={styles.reading} aria-live="polite">{read === undefined ? t("bingo.tapForName") : textOf(read)}</p>
        </div>
    );
}
