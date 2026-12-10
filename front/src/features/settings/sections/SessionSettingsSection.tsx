import { useState } from "react";
import { Alert, Button, Card, Flex, Input, message, Modal } from "antd";
import { BarChartOutlined, BulbOutlined, CopyOutlined, UploadOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import {
    closeSession,
    updateSession,
    useGetSessionByKey,
} from "../../../api/generated/endpoints/sessions/sessions";
import { useAppStore } from "../../../AppSlice";
import { useAuthStore } from "../../../AuthSlice";
import { report } from "../../../lib/api/changes";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { canManageSession } from "../../../model/permissions";
import { copyToClipboard } from "../../../shared/copyToClipboard";
import { INGREDIENT_PROMPT } from "../ingredientPrompt";
import { ExportIngredientsButton } from "./ExportIngredientsButton";
import { ImportIngredientsModal } from "./ImportIngredientsModal";
import { PartySettingsCard } from "./PartySettingsCard";
import { SettingsAction } from "./SettingsField";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import "../SettingsView.css";
import { LoadingBlock } from "../../../shared/Loading/Loading";

/** The current session: its name, its ingredient catalog as a file, its party, its recap and its end. */
export function SessionSettingsSection() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const session = useAppStore((state) => state.session);
    const setSession = useAppStore((state) => state.setSession);
    const clearSession = useAppStore((state) => state.clearSession);
    const user = useAuthStore((state) => state.user);
    const sessionKey = session?.key ?? "";
    const { data: stored, isLoading } = useGetSessionByKey(
        { session_key: sessionKey },
        { swr: { enabled: !!sessionKey, onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true } },
    );
    const canManage = canManageSession(user, stored ?? session);

    const [name, setName] = useState("");
    const [savingName, setSavingName] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [promptOpen, setPromptOpen] = useState(false);
    const [confirmingEnd, setConfirmingEnd] = useState(false);

    const [namedFrom, setNamedFrom] = useState<typeof stored>(undefined);
    if (stored && stored !== namedFrom) {
        setNamedFrom(stored);
        setName(stored.name);
    }

    function saveName() {
        if (!session || !name.trim()) return;
        setSavingName(true);
        void updateSession(session.id, { name: name.trim() })
            .then((renamed) => {
                setSession(renamed);
                void report({ type: "sessionRenamed", sessionKey });
                message.success(t("common.saved"));
            })
            .catch((e: unknown) => {
                console.error("Failed to update session:", e);
                message.error(t("common.saveFailed"));
            })
            .finally(() => setSavingName(false));
    }

    async function endSession() {
        try {
            await closeSession({ key: sessionKey });
            setConfirmingEnd(false);
            clearSession();
            void navigate(`/recap/${encodeURIComponent(sessionKey)}`);
        } catch (e) {
            console.error("Failed to close session:", e);
            message.error(t("session.closeFailed"));
        }
    }

    if (isLoading) {
        return (
            <div className="settings-session-tab">
                <LoadingBlock rows={5} />
            </div>
        );
    }

    return (
        <div className="settings-session-tab">
            {!canManage && (
                <Alert
                    type="info"
                    showIcon
                    title={t("settings.onlyCreatorManages")}
                    className="mb-24"
                />
            )}

            <Card title={t("session.sessionName")} className="settings-card mb-24">
                <Flex gap={8}>
                    <Input
                        size="large"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t("common.enterName")}
                        maxLength={MAX_NAME_LENGTH}
                        onPressEnter={saveName}
                        disabled={!canManage || savingName}
                        aria-label={t("session.sessionName")}
                    />
                    {canManage && (
                        <Button
                            type="primary"
                            size="large"
                            onClick={saveName}
                            loading={savingName}
                            disabled={!name.trim() || name === stored?.name}
                        >
                            {t("common.save")}
                        </Button>
                    )}
                </Flex>
            </Card>

            <Card title={t("settings.ingredientsTitle")} className="settings-card mb-24">
                <SettingsAction label={t("settings.export")} help={t("settings.exportDescription")}>
                    <ExportIngredientsButton sessionKey={sessionKey} />
                </SettingsAction>
                <SettingsAction label={t("settings.import")} help={t("settings.importDescription")}>
                    <Button
                        icon={<UploadOutlined />}
                        onClick={() => setImportOpen(true)}
                        disabled={!sessionKey}
                        className="settings-action-button"
                    >
                        {t("settings.import")}
                    </Button>
                </SettingsAction>
                <SettingsAction label={t("settings.prompt")} help={t("settings.promptDescription")}>
                    <Button icon={<BulbOutlined />} onClick={() => setPromptOpen(true)} className="settings-action-button">
                        {t("settings.viewPrompt")}
                    </Button>
                </SettingsAction>
            </Card>

            {stored && <PartySettingsCard session={stored} />}

            <Card title={t("settings.evening")} className="settings-card">
                <SettingsAction label={t("recap.title")} help={t("recap.description")}>
                    <Button
                        icon={<BarChartOutlined />}
                        onClick={() => navigate(`/recap/${encodeURIComponent(sessionKey)}`)}
                        disabled={!sessionKey}
                        className="settings-action-button"
                    >
                        {t("recap.show")}
                    </Button>
                </SettingsAction>
                {canManage && (
                    <SettingsAction label={t("session.eveningOver")} help={t("session.endDescription")}>
                        <Button danger onClick={() => setConfirmingEnd(true)} className="settings-action-button">
                            {t("session.endSession")}
                        </Button>
                    </SettingsAction>
                )}
            </Card>

            <ImportIngredientsModal open={importOpen} sessionKey={sessionKey} onClose={() => setImportOpen(false)} />

            <Modal
                title={t("session.confirmCloseTitle")}
                open={confirmingEnd}
                onCancel={() => setConfirmingEnd(false)}
                footer={[
                    <Button key="cancel" onClick={() => setConfirmingEnd(false)}>
                        {t("common.cancel")}
                    </Button>,
                    <Button key="confirm" type="primary" danger onClick={endSession}>
                        {t("session.endSession")}
                    </Button>,
                ]}
            >
                <p>{t("session.confirmCloseMessage")}</p>
            </Modal>

            <Modal
                title={t("settings.llmPrompt")}
                open={promptOpen}
                onCancel={() => setPromptOpen(false)}
                footer={[
                    <Button key="copy" icon={<CopyOutlined />} onClick={() => copyToClipboard(INGREDIENT_PROMPT, t)} className="full-width">
                        {t("settings.copyPrompt")}
                    </Button>,
                    <Button key="close" onClick={() => setPromptOpen(false)} className="full-width mt-8">
                        {t("auth.close")}
                    </Button>,
                ]}
                width={700}
            >
                <div className="stack-16">
                    <div className="settings-prompt-description">
                        {t("settings.promptModalDescription")}
                    </div>
                    <Input.TextArea
                        value={INGREDIENT_PROMPT}
                        readOnly
                        rows={20}
                        className="settings-prompt"
                    />
                </div>
            </Modal>
        </div>
    );
}
