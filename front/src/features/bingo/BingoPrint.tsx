import { type CSSProperties, useEffect, useEffectEvent } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { NamedBingoCardDto } from "../../api/generated/model";
import { useCurrentSession } from "../../shared/currentSession";
import { BrokenName } from "./BrokenName";
import "./BingoPrint.css";

/**
 * Everybody's card on paper, four to a page, for whoever has no phone or likes a pen better. Opens the browser's print
 * dialog once it is there. Without the marks so far: a sheet lies around, and one of them may still be a secret.
 */
export function BingoPrint({ cards, onPrinted }: { cards: NamedBingoCardDto[]; onPrinted: () => void }) {
    const { t } = useTranslation();
    const session = useCurrentSession();

    const done = useEffectEvent(onPrinted);

    useEffect(() => {
        const onAfterPrint = () => done();
        window.addEventListener("afterprint", onAfterPrint);
        window.print();
        return () => window.removeEventListener("afterprint", onAfterPrint);
    }, []);

    return createPortal(
        <div className="bingo-print">
            {cards.map(({ user, card }) => (
                <section key={user.id} className="bingo-print-card" data-size={card.size} style={{ "--size": card.size } as CSSProperties}>
                    <h2 className="bingo-print-name">{user.name}</h2>
                    <p className="bingo-print-session">{t("bingo.title")} · {session.name}</p>
                    <div className="bingo-print-grid">
                        {card.cells.map(({ label }, cell) => (
                            // eslint-disable-next-line @eslint-react/no-array-index-key -- a cell is its place
                            <span key={cell} className={label === null ? "bingo-print-cell bingo-print-free" : "bingo-print-cell"}>
                                <span>{label === null ? t("bingo.free") : <BrokenName name={label} />}</span>
                            </span>
                        ))}
                    </div>
                </section>
            ))}
        </div>,
        document.body,
    );
}
