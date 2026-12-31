import { Card, Flex } from "antd";
import { useTranslation } from "react-i18next";
import { useGetBingo } from "../../api/generated/endpoints/bingo/bingo";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { BingoWinnerList } from "../../shared/bingo/BingoWinners";
import { BingoIcon } from "../../shared/icons/DomainIcons";

/** Who won the session's last bingo, which no page of a closed session shows; nothing if nobody did. */
export function RecapBingo({ sessionKey }: { sessionKey: string }) {
    const { t } = useTranslation();
    const { data } = useGetBingo({ session_key: sessionKey }, { swr: { onErrorRetry } });
    if (!data?.game || data.game.winners.length === 0) return null;

    return (
        <Card className="mt-24" title={<Flex gap={8} align="center"><BingoIcon />{t("bingo.title")}</Flex>}>
            <BingoWinnerList winners={data.game.winners} />
        </Card>
    );
}
