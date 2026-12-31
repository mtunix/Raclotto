import { useEffect } from "react";
import { Button } from "antd";
import { SWRConfig, useSWRConfig } from "swr";
import { useTranslation } from "react-i18next";
import type { SessionDto } from "../../api/generated/model";
import i18n, { changeLanguage } from "../../i18n";
import { onChange } from "../../lib/api/changes";
import { BingoContext } from "../../shared/bingo/useBingo";
import { useHeldBingo } from "../../shared/bingo/useHeldBingo";
import { CurrentSessionProvider } from "../../shared/currentSession";
import { useUpdateAtOnce } from "../../shared/update/update";
import { Dashboard } from "../dashboard/components/Dashboard";
import { askAsDisplay } from "./displayToken";
import { useDisplay } from "./useDisplay";
import { WaitingScreen } from "./WaitingScreen";
import "./TvView.css";

// A cache of its own: the same address has other answers for whoever is signed in to this browser.
const AS_DISPLAY = { provider: () => new Map(), use: [askAsDisplay] };

const NO_EVENTS: [] = [];

/** While it lasts, the screen speaks `language`; afterwards what it spoke before. */
function useLanguageOf(language: string | null | undefined) {
    useEffect(() => {
        if (!language) return;
        const before = i18n.language;
        changeLanguage(language);
        return () => changeLanguage(before);
    }, [language]);
}

function PairedScreen({ session, onStartAnew }: { session: SessionDto; onStartAnew: () => void }) {
    const { t } = useTranslation();
    const { mutate } = useSWRConfig();
    const { game } = useHeldBingo(session.key, NO_EVENTS);
    // `report` refetches from the app's cache, not from this one.
    useEffect(() => onChange(({ type }) => void (type === "bingoWon" && mutate(() => true))), [mutate]);

    return (
        <main className="tv">
            <BingoContext value={game}><Dashboard onDisplay /></BingoContext>
            {/* Out of the way: whoever stands here may not manage the session, and a closed one's settings open to nobody. */}
            <div className="tv-foot">
                <Button type="text" onClick={onStartAnew}>{t("display.newCode")}</Button>
            </div>
        </main>
    );
}

function Screen() {
    const { paired, code, failed, lostSince, startAnew } = useDisplay();
    useLanguageOf(paired?.language);

    if (!paired) return <WaitingScreen code={code} failed={failed} lostSince={lostSince} />;
    return (
        <CurrentSessionProvider session={paired.session}>
            <PairedScreen session={paired.session} onStartAnew={startAnew} />
        </CurrentSessionProvider>
    );
}

/** `/tv`: a screen nobody signs in on. It shows a code, and once whoever manages a session typed that, the session's dashboard. */
export function TvView() {
    // Nobody may stand near to tap a notice.
    useUpdateAtOnce();
    return <SWRConfig value={AS_DISPLAY}><Screen /></SWRConfig>;
}
