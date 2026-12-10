import { useEffect, useState } from "react";
import {Alert, Button} from "antd";
import {TabBar, Toolbar} from "../Toolbar/Toolbar";
import {LoadingBlock} from "../Loading/Loading";
import {EventDisplay, useEventToasts} from "../EventDisplay/EventDisplay";
import {dismissSessionEvent, useSessionEvents} from "../EventDisplay/sessionEvents";
import {RulesIntroModal} from "../Rules/RulesIntroModal";
import {useAppStore} from "../../AppSlice";
import {useAuthStore} from "../../AuthSlice";
import {useNavigate, useParams, Outlet, useLocation} from "react-router";
import {useTranslation} from "react-i18next";
import type {TFunction} from "i18next";
import {PageHeader} from "../PageHeader/PageHeader";
import "./MainScreen.css";


export function MainScreen() {
    const { t } = useTranslation();
    const session = useAppStore((state) => state.session);
    const navigate = useNavigate();
    const {sessionId} = useParams<{sessionId: string}>();
    const location = useLocation();

    const sessionKey = session?.key || "";
    const isGuest = useAuthStore((state) => state.user?.is_guest ?? false);
    const [guestNoticeClosed, setGuestNoticeClosed] = useState(false);
    
    const { data: events = [] } = useSessionEvents(sessionKey);
    useEventToasts(sessionKey, events);

    useEffect(() => {
        // Only redirect if we have both session and sessionId and they don't match
        // Don't redirect if session is still loading/being set
        // Give it a moment - SessionLayout should set the session
        if (session && sessionId && session.id.toString() !== sessionId) {
            // Session doesn't match URL - this shouldn't happen if SessionLayout is working
            // But give a small delay in case session is being updated
            const timeout = setTimeout(() => {
                if (session && session.id.toString() !== sessionId) {
            void navigate("/");
                }
            }, 500);
            return () => clearTimeout(timeout);
        }
    }, [session, sessionId, navigate]);

    const handleDismissEvent = (eventId: number) => {
        dismissSessionEvent(sessionKey, eventId).catch((error) => {
            console.error("Failed to dismiss event:", error);
        });
    };



    const removeWidthCap = useAppStore((state) => state.removeWidthCap);
    const title = pageTitle(location.pathname, t);
    const pageClass = removeWidthCap ? "main-screen main-screen-wide" : "main-screen";

    // SessionLayout loads the session; on a refresh the store may get it a moment after this renders.
    if (!session) {
        return (
            <div className={pageClass}>
                <main className="main-screen-page">
                    <LoadingBlock/>
                </main>
            </div>
        );
    }

    return (
        <div className={pageClass}>
            <RulesIntroModal/>
            <Toolbar/>
            <main className="main-screen-page">
                {/* It leads to the settings, where the account is kept. */}
                {isGuest && !guestNoticeClosed && !location.pathname.endsWith("/settings") && (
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
                <EventDisplay events={events} onDismiss={handleDismissEvent}/>
                {title !== undefined && <PageHeader title={title} />}
                <Outlet/>
            </main>
            <TabBar/>
        </div>
    );
}

const PAGE_TITLES: [string, string][] = [
    ["/generate", "nav.draw"],
    ["/settings", "common.settings"],
    ["/history", "toolbar.historyTitle"],
    ["/add", "ingredient.ingredients"],
    ["/achievements", "toolbar.achievementsTitle"],
    ["/dashboard", "toolbar.dashboardTitle"],
    ["/profile", "profile.title"],
];

/** The title of the session's page at `path`; its start page has none. */
function pageTitle(path: string, t: TFunction): string | undefined {
    const match = PAGE_TITLES.find(([segment]) => path.includes(segment));
    return match && t(match[1]);
}
