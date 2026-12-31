import { Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { BingoGameDto } from "../../api/generated/model";
import { UserAvatar } from "../UserAvatar/UserAvatar";
import styles from "./BingoWinners.module.css";

/** How far the game is, and who has won, the first ones first; those who won with the same pan did so together. */
export function BingoWinners({ game }: { game: BingoGameDto }) {
    const { t } = useTranslation();
    return (
        <>
            <p className={styles.state}>
                {t("bingo.players", { count: game.players })}
                {" · "}
                {t("bingo.pans", { count: game.turn })}
            </p>
            {game.winners.length === 0 ? (
                <p className={styles.none}>{t("bingo.noWinner")}</p>
            ) : (
                <ol className={styles.winners} aria-label={t("bingo.winners")}>
                    {game.winners.map(({ user, turn }) => (
                        <li key={user.id} className={styles.winner}>
                            <UserAvatar user={user} size={32} />
                            <Typography.Text strong ellipsis className={styles.name}>{user.name}</Typography.Text>
                            <span className={styles.pan}>{t("bingo.withPan", { pan: turn })}</span>
                        </li>
                    ))}
                </ol>
            )}
        </>
    );
}
