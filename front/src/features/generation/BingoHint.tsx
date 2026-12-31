import { RightOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { LABELS, markedOn, useBingo } from "../../shared/bingo/useBingo";
import { useCurrentSession } from "../../shared/currentSession";
import { BingoIcon } from "../../shared/icons/DomainIcons";
import styles from "./BingoHint.module.css";

/** One line that leads to the bingo while a game runs. */
export function BingoHint() {
    const { t } = useTranslation();
    const { id } = useCurrentSession();
    const game = useBingo();
    if (!game) return null;
    const { card } = game;
    const progress = card && `${t("bingo.title")}: ${t("bingo.progress", { count: markedOn(card), total: LABELS })}`;

    return (
        <Link to={`/${id}/bingo`} className={styles.hint}>
            <BingoIcon className={styles.icon} />
            <span className={styles.text}>{card?.won_turn ? t("bingo.won", { pan: card.won_turn }) : (progress ?? t("bingo.hintNoCard"))}</span>
            <RightOutlined aria-hidden />
        </Link>
    );
}
