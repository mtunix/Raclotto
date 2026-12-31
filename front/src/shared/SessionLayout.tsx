import { useEffect } from 'react';
import { Card, Button } from 'antd';
import { Outlet, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LoadingPage } from './Loading/Loading';
import { CurrentSessionProvider, useRouteSession } from './currentSession';

/** A session's routes: they render once the session the URL names is known, start over with another, and read it with `useCurrentSession`. */
export function SessionLayout() {
    const { sessionId = "" } = useParams<{ sessionId: string }>();
    const navigate = useNavigate();
    const {t} = useTranslation();
    const route = useRouteSession(sessionId);

    useEffect(() => {
        if (!sessionId) {
            void navigate("/");
        }
    }, [sessionId, navigate]);

    if (!sessionId) {
        return null;
    }

    if (route.status === "ready") {
        return (
            <CurrentSessionProvider key={route.session.id} session={route.session}>
                <Outlet/>
            </CurrentSessionProvider>
        );
    }

    if (route.status === "loading") {
        return <LoadingPage/>;
    }

    return (
        <Card>
            <p>{route.status === "error" ? t("session.errorLoadingSession") : t("session.sessionNotFound")}</p>
            <Button type="primary" onClick={() => navigate("/")}>
                {t("session.backToSessions")}
            </Button>
        </Card>
    );
}
