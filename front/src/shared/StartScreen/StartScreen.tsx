import {Button, Form, Input, Select, Card, Row, Col, Space, Tag} from "antd";
import {LoadingBlock} from "../Loading/Loading";
import ErrorPage from "../ErrorPage/ErrorPage";
import {useListSessions} from "../../api/generated/endpoints/sessions/sessions";
import type {SessionDto} from "../../api/generated/model";
import {onErrorRetry} from "../../lib/api/swrHooks";
import { useState, useMemo, type ChangeEvent } from "react";
import { LogoutOutlined } from "@ant-design/icons";
import {useNavigate} from "react-router";
import {useTranslation} from "react-i18next";
import {useAuthStore} from "../../AuthSlice";
import {canManageSession} from "../../model/permissions";
import { MAX_NAME_LENGTH } from "../../model/limits";
import { useSignOut } from "../useSignOut";
import { sessionLifecycle } from "../currentSession";
import { useChange } from "../../lib/api/useChange";
import "./StartScreen.css";

export function JoinSession() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const {data, isLoading, error} = useListSessions({include_inactive: true}, {swr: {onErrorRetry}});
    const [selectedIndex, setSelectedIndex] = useState(0);
    const { pending: reactivating, run } = useChange();
    const user = useAuthStore((state) => state.user);

    // Sort sessions: active first, then inactive
    const sortedSessions = useMemo(() => {
        if (!data) return [];
        return [...data].sort((a, b) => {
            // Active sessions first (true comes before false)
            if (a.active && !b.active) return -1;
            if (!a.active && b.active) return 1;
            // If both have same active status, maintain original order
            return 0;
        });
    }, [data]);

    function join() {
        const selectedSession = sortedSessions[selectedIndex];
        if (!selectedSession) return;
        if (selectedSession.active) {
            void navigate(`/${selectedSession.id}/generate`);
            return;
        }
        void run(
            () => sessionLifecycle.reactivate(selectedSession.key).then((reactivated) => navigate(`/${reactivated.id}/generate`)),
            { failed: t("session.reactivateFailed"), succeeded: t("session.reactivated") },
        );
    }

    function onSessionSelected(value: number) {
        setSelectedIndex(value);
    }

    const [indexedSessions, setIndexedSessions] = useState(sortedSessions);
    if (indexedSessions !== sortedSessions) {
        setIndexedSessions(sortedSessions);
        if (sortedSessions.length > 0) setSelectedIndex(0);
    }

    if (isLoading) {
        return (
            <Card title={t("session.joinExisting")}>
                <LoadingBlock rows={2} />
            </Card>
        );
    }
    if (error) return <ErrorPage/>;
    if (!sortedSessions || sortedSessions.length === 0) {
        return (
            <Card title={t("session.joinExisting")}>
                <p className="start-empty">{t("session.noSessionsAvailable")}</p>
            </Card>
        );
    }

    const selected: SessionDto | undefined = sortedSessions[selectedIndex];
    // A closed session only its creator or an admin can reopen; everyone else sees how it went.
    const recapOnly = selected !== undefined && !selected.active && !canManageSession(user, selected);

    return (
        <Card title={t("session.joinExisting")} className="start-card">
            <Form layout="vertical">
                <Form.Item label={t("session.session")} className="mb-24">
                    <Select 
                        value={selectedIndex} 
                        onChange={onSessionSelected}
                        className="full-width"
                        size="large"
                        options={sortedSessions.map((session: SessionDto, i: number) => ({
                            value: i,
                            label: session.active
                                ? session.name
                                : `${session.name} ${t("session.inactive")}`,
                        }))}
                    />
                </Form.Item>
                <Form.Item className="mb-0">
                    {selected && !selected.active && (
                        <div className="start-closed-notice">
                            <Tag color="orange" className="mb-8">
                                {t("session.inactive")}
                            </Tag>
                            <div className="start-closed-message">
                                {recapOnly
                                    ? t("session.closedMessage")
                                    : t("session.reactivateMessage")}
                            </div>
                        </div>
                    )}
                    {recapOnly ? (
                        <Button type="primary" block size="large" onClick={() => navigate(`/recap/${encodeURIComponent(selected.key)}`)}>
                            {t("recap.show")}
                        </Button>
                    ) : (
                    <Button 
                        type="primary" 
                        onClick={join} 
                        disabled={!sortedSessions || sortedSessions.length === 0 || reactivating}
                        loading={reactivating}
                        block
                        size="large"
                    >
                        {reactivating 
                            ? t("session.reactivating")
                            : (selected && !selected.active
                                ? t("session.joinAndReactivate")
                                : t("session.join"))
                        }
                    </Button>
                    )}
                    {selected && !selected.active && !recapOnly && (
                        <Button type="link" block onClick={() => navigate(`/recap/${encodeURIComponent(selected.key)}`)}>
                            {t("recap.show")}
                        </Button>
                    )}
                </Form.Item>
            </Form>
        </Card>
    );
}

export function SessionSelector() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [sessionName, setSessionName] = useState("");
    const { pending: isCreating, run } = useChange();

    function onNameChanged(e: ChangeEvent<HTMLInputElement>) {
        setSessionName(e.target.value);
    }

    function create() {
        if (sessionName.trim().length === 0) {
            return;
        }
        void run(() => sessionLifecycle.create(sessionName.trim()).then((session) => navigate(`/${session.id}/add`)), {
            failed: t("session.createFailed"),
        });
    }

    return (
        <div className="start-selector">
            <Row gutter={[24, 24]}>
                <Col xs={24} sm={24} md={12}>
                    <Card title={t("session.createNew")} className="start-card">
                        <Form layout="vertical">
                            <Form.Item label={t("session.sessionName")} className="mb-24">
                                <Input
                                    type="text"
                                    placeholder={t("session.sessionNamePlaceholder")}
                                    maxLength={MAX_NAME_LENGTH}
                                    value={sessionName}
                                    onChange={onNameChanged}
                                    disabled={isCreating}
                                    size="large"
                                    onPressEnter={create}
                                />
                            </Form.Item>
                            <Form.Item className="mb-0">
                                <Button 
                                    type="primary" 
                                    onClick={create}
                                    disabled={sessionName.trim().length === 0 || isCreating}
                                    block
                                    size="large"
                                    loading={isCreating}
                                >
                                    {isCreating ? t("session.creating") : t("common.create")}
                                </Button>
                            </Form.Item>
                        </Form>
                    </Card>
                </Col>
                <Col xs={24} sm={24} md={12}>
                    <JoinSession/>
                </Col>
            </Row>
            <Space wrap className="start-rules-link">
                <Button type="link" className="start-rules-button" onClick={() => navigate("/rules")}>
                    {t("rules.newHere")}
                </Button>
                <Button type="link" className="start-rules-button" onClick={() => navigate("/tv")}>
                    {t("display.thisIsAScreen")}
                </Button>
            </Space>
        </div>
    );
}

/** The start page: who is signed in, a way out, and the sessions to create or join. */
export function StartScreen() {
    const { t } = useTranslation();
    const user = useAuthStore((state) => state.user);
    const { signOut, contextHolder } = useSignOut();

    return (
        <div className="start-screen">
            {contextHolder}
            <div className="start-header">
                <h1 className="start-welcome">{t("session.welcome", { name: user?.name ?? "" })}</h1>
                <Button icon={<LogoutOutlined />} onClick={signOut}>
                    {t("auth.logout")}
                </Button>
            </div>
            <SessionSelector/>
        </div>
    );
}
