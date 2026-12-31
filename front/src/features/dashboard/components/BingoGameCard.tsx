import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { BingoWinners } from "../../../shared/bingo/BingoWinners";
import { useBingo } from "../../../shared/bingo/useBingo";
import { useCurrentSession } from "../../../shared/currentSession";
import { DashboardCard } from "./DashboardCard";

/** How the session's bingo stands; nothing without one. */
export function BingoGameCard() {
    const { t } = useTranslation();
    const { id } = useCurrentSession();
    const game = useBingo();
    if (!game) return null;

    return (
        <DashboardCard title={t("bingo.title")} extra={<Link to={`/${id}/bingo`}>{t("bingo.toGame")}</Link>}>
            <BingoWinners game={game} />
        </DashboardCard>
    );
}
