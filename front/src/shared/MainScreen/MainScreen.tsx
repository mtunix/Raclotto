import { useState } from "react";
import {Alert, Button} from "antd";
import {TabBar, Toolbar} from "../Toolbar/Toolbar";
import {EventDisplay, useEventToasts} from "../EventDisplay/EventDisplay";
import {dismissRounds, dismissSessionEvent, roundPanOf, useSessionEvents, useToldEvents} from "../EventDisplay/sessionEvents";
import {RulesIntroModal} from "../Rules/RulesIntroModal";
import {useAppStore} from "../../AppSlice";
import {useAuthStore} from "../../AuthSlice";
import {BingoContext} from "../bingo/useBingo";
import {useHeldBingo} from "../bingo/useHeldBingo";
import {useNavigate, Outlet, useLocation} from "react-router";
import {useTranslation} from "react-i18next";
import type {TFunction} from "i18next";
import type { EventDto } from "../../api/generated/model";
import {PageHeader} from "../PageHeader/PageHeader";
import { useCurrentSession } from "../currentSession";
import { NewYear } from "../NewYear/NewYear";
import { UpdateNotice } from "../update/UpdateNotice";
import { AllergenNotice } from "./AllergenNotice";
import "./MainScreen.css";


export function MainScreen() {
    const { t } = useTranslation();
    const session = useCurrentSession();
    const navigate = useNavigate();
    const location = useLocation();

    const sessionKey = session.key;
    const isGuest = useAuthStore((state) => state.user?.is_guest ?? false);
    const userId = useAuthStore((state) => state.user?.id);
    const [guestNoticeClosed, setGuestNoticeClosed] = useState(false);
    
    const { data = NONE } = useSessionEvents(sessionKey);
    const { game, tells } = useHeldBingo(sessionKey, data);
    const events = useEventsOnceDrawn(data).filter(tells);
    const onDashboard = location.pathname.endsWith("/dashboard");
    const onGenerate = location.pathname.endsWith("/generate");
    const told = useToldEvents(events, onDashboard);
    useEventToasts(sessionKey, told);

    const handleDismissEvent = (eventId: number) => {
        const served = events.filter(({ id }) => id === eventId).map((event) => roundPanOf(event, userId)).at(0);
        const dismissed =
            userId !== undefined && served !== undefined
                ? dismissRounds(sessionKey, userId, served)
                : dismissSessionEvent(sessionKey, eventId);
        dismissed.catch((error) => {
            console.error("Failed to dismiss event:", error);
        });
    };

    const removeWidthCap = useAppStore((state) => state.removeWidthCap);
    const inSettings = location.pathname.endsWith("/settings");
    const title = pageTitle(location.pathname, t);
    const pageClass = removeWidthCap ? "main-screen main-screen-wide" : "main-screen";

    return (
        <div className={pageClass}>
            <RulesIntroModal/>
            <Toolbar/>
            {/* The dashboard has its own, inside what it fills the screen with. */}
            {session.active && !onDashboard && <NewYear />}
            <main className="main-screen-page">
                {/* Both notices lead to the settings, which have their own. */}
                {!inSettings && <AllergenNotice settingsPath={`/${session.id}/settings`} />}
                {isGuest && !guestNoticeClosed && !inSettings && (
                    <Alert
                        type="info"
                        showIcon
                        className="main-screen-notice"
                        title={t("guest.notice")}
                        closable={{ onClose: () => setGuestNoticeClosed(true) }}
                        action={
                            <Button size="small" type="primary" onClick={() => navigate(`/${session.id}/settings`)}>
                                {t("guest.keepAccountButton")}
                            </Button>
                        }
                    />
                )}
                <EventDisplay
                    events={told}
                    onDismiss={handleDismissEvent}
                    onShowPan={(panId) => void navigate(`/${session.id}/generate?pan=${panId}`, { preventScrollReset: onGenerate })}
                    onShowPrivately={onDashboard ? () => void navigate(`/${session.id}/history`) : undefined}
                />
                <UpdateNotice />
                {title !== undefined && <PageHeader title={title} />}
                <BingoContext value={game}><Outlet/></BingoContext>
            </main>
            <TabBar/>
        </div>
    );
}

const NONE: EventDto[] = [];

/** The session's events, new ones only once no pan is being drawn here, which they may be about; an allergen warning doesn't wait. */
function useEventsOnceDrawn(data: EventDto[]): EventDto[] {
    const drawing = useAppStore((state) => state.roll === "drawing");
    const [known, setKnown] = useState(data);
    if (!drawing && known !== data) setKnown(data);
    if (!drawing) return data;
    return data.filter((event) => event.event_type === "allergen_added" || known.some(({ id }) => id === event.id));
}

const PAGE_TITLES: [string, string][] = [
    ["/generate", "nav.draw"],
    ["/settings", "common.settings"],
    ["/history", "toolbar.historyTitle"],
    ["/add", "ingredient.ingredients"],
    ["/achievements", "toolbar.achievementsTitle"],
    ["/dashboard", "toolbar.dashboardTitle"],
    ["/profile", "profile.title"],
    ["/bingo", "bingo.title"],
];

/** The title of the session's page at `path`; the address of the session alone has none, it leads on to rolling. */
function pageTitle(path: string, t: TFunction): string | undefined {
    const match = PAGE_TITLES.find(([segment]) => path.includes(segment));
    return match && t(match[1]);
}
