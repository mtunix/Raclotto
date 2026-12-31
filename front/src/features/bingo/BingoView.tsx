import { useState } from "react";
import { Button, Card, Popconfirm, Segmented, Typography } from "antd";
import { PlusOutlined, PrinterOutlined, ReloadOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { listBingoCards, startBingo, takeBingoCard } from "../../api/generated/endpoints/bingo/bingo";
import { type BingoCardDto, BingoSize, type NamedBingoCardDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";
import { useChange } from "../../lib/api/useChange";
import { BingoWinners } from "../../shared/bingo/BingoWinners";
import { progressOf, useBingo } from "../../shared/bingo/useBingo";
import { useCurrentSession } from "../../shared/currentSession";
import { EmptyState } from "../../shared/EmptyState/EmptyState";
import { BingoIcon } from "../../shared/icons/DomainIcons";
import { LoadingBlock } from "../../shared/Loading/Loading";
import { BingoCard } from "./BingoCard";
import { BingoList } from "./BingoList";
import { BingoPrint } from "./BingoPrint";
import styles from "./BingoView.module.css";

/** The session's bingo: the user's card, how the game stands, and for whoever manages the session the way to run one. */
export function BingoView() {
    const { t } = useTranslation();
    const session = useCurrentSession();
    const game = useBingo();
    const manages = session.may_manage;
    const { pending: starting, run } = useChange();
    const [chosen, setChosen] = useState<BingoSize>();
    const size = chosen ?? game?.size ?? BingoSize.NUMBER_5;
    const sizePicker = <SizePicker size={size} onChange={setChosen} />;

    function start() {
        void run(
            () =>
                startBingo({ session_key: session.key, replaces: game?.key ?? null, size }).finally(() =>
                    // Also if somebody else was faster: then theirs is the one to show.
                    report({ type: "bingoChanged", sessionKey: session.key }),
                ),
            { failed: t("bingo.startFailed") },
        );
    }

    if (game === undefined) return <LoadingBlock rows={6} />;

    return (
        <>
            <p className={styles.explanation}>{t("bingo.explanation")}</p>
            {game === null ? (
                <EmptyState
                    icon={<BingoIcon />}
                    title={t("bingo.none")}
                    action={
                        manages ? (
                            <>
                                {sizePicker}
                                <Button type="primary" size="large" icon={<BingoIcon />} loading={starting} onClick={start}>{t("bingo.start")}</Button>
                            </>
                        ) : (
                            <Typography.Text type="secondary">{t("bingo.noneForGuests")}</Typography.Text>
                        )
                    }
                />
            ) : (
                <div className={styles.page}>
                    <section className={styles.main}>
                        {game.card ? <OwnCard card={game.card} gameKey={game.key} /> : <NoCard sessionKey={session.key} />}
                    </section>
                    <Card className={styles.side} title={t("bingo.game")}>
                        <BingoWinners game={game} />
                        {manages && (
                            <div className={styles.actions}>
                                <PrintButton sessionKey={session.key} />
                                <Popconfirm
                                    placement="topLeft"
                                    title={t("bingo.startAgainTitle")}
                                    description={<div className={styles.confirm}><p>{t("bingo.startAgainText")}</p>{sizePicker}</div>}
                                    okText={t("bingo.confirmStart")}
                                    cancelText={t("common.cancel")}
                                    onOpenChange={(open) => { if (open) setChosen(undefined); }}
                                    onConfirm={start}
                                >
                                    <Button icon={<ReloadOutlined />} loading={starting}>{t("bingo.startAgain")}</Button>
                                </Popconfirm>
                            </div>
                        )}
                    </Card>
                </div>
            )}
        </>
    );
}

/** Of the cards of the next game. */
function SizePicker({ size, onChange }: { size: BingoSize; onChange: (size: BingoSize) => void }) {
    const { t } = useTranslation();
    return (
        <div className={styles.size}>
            <Segmented
                aria-label={t("bingo.size")}
                value={size}
                onChange={onChange}
                options={Object.values(BingoSize).map((value) => ({ value, label: `${value}×${value}` }))}
            />
            <p>{t("bingo.sizeHint")}</p>
        </div>
    );
}

function OwnCard({ card, gameKey }: { card: BingoCardDto; gameKey: string }) {
    const { t } = useTranslation();
    const [view, setView] = useState<"card" | "list">("card");
    return (
        <>
            {card.won_turn !== null && <p role="status" className={styles.won}><BingoIcon />{t("bingo.won", { pan: card.won_turn })}</p>}
            <div className={styles.toolbar}>
                <span>{t("bingo.progress", progressOf(card))}</span>
                <Segmented
                    value={view}
                    onChange={setView}
                    options={[{ value: "card", label: t("bingo.asCard") }, { value: "list", label: t("bingo.asList") }]}
                />
            </div>
            {view === "card" ? <BingoCard key={gameKey} card={card} /> : <BingoList card={card} />}
        </>
    );
}

function NoCard({ sessionKey }: { sessionKey: string }) {
    const { t } = useTranslation();
    const { pending, run } = useChange();

    function take() {
        void run(
            () => takeBingoCard({ session_key: sessionKey }).then(() => report({ type: "bingoChanged", sessionKey })),
            { failed: t("bingo.takeCardFailed") },
        );
    }

    return (
        <EmptyState
            icon={<BingoIcon />}
            title={t("bingo.noCard")}
            action={
                <>
                    <p className={styles.noCard}>{t("bingo.noCardText")}</p>
                    <Button type="primary" size="large" icon={<PlusOutlined />} loading={pending} onClick={take}>{t("bingo.takeCard")}</Button>
                </>
            }
        />
    );
}

function PrintButton({ sessionKey }: { sessionKey: string }) {
    const { t } = useTranslation();
    const { pending, run } = useChange();
    const [sheet, setSheet] = useState<{ cards: NamedBingoCardDto[]; tap: number }>();

    function print() {
        void run(
            () =>
                listBingoCards({ session_key: sessionKey }).then((cards) =>
                    setSheet((last) => ({ cards, tap: (last?.tap ?? 0) + 1 })),
                ),
            { failed: t("bingo.printFailed") },
        );
    }

    return (
        <>
            <Button icon={<PrinterOutlined />} loading={pending} onClick={print}>{t("bingo.print")}</Button>
            {/* A new one for each tap: not every browser says that it is done with the last. */}
            {sheet && <BingoPrint key={sheet.tap} cards={sheet.cards} onPrinted={() => setSheet(undefined)} />}
        </>
    );
}
