import { useState } from "react";
import { Alert, Button, Card, Flex, Input, Modal } from "antd";
import { BarChartOutlined, BulbOutlined, CopyOutlined, UploadOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useChange } from "../../../lib/api/useChange";
import { copyToClipboard } from "../../../shared/copyToClipboard";
import { sessionLifecycle, useCurrentSession } from "../../../shared/currentSession";
import { INGREDIENT_PROMPT } from "../ingredientPrompt";
import { CoHostsCard } from "./CoHostsCard";
import { ExportIngredientsButton } from "./ExportIngredientsButton";
import { ImportIngredientsModal } from "./ImportIngredientsModal";
import { PartySettingsCard } from "./PartySettingsCard";
import { ScreensCard } from "./ScreensCard";
import { SettingsAction } from "./SettingsField";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import { cleanName } from "../../../model/names";
import "../SettingsView.css";

/** The current session: its name, its ingredient catalog as a file, who manages it too, its party, its recap and its end. */
export function SessionSettingsSection() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const session = useCurrentSession();
    const sessionKey = session.key;
    const canManage = session.may_manage;

    // What somebody typed here; without it, or without the right to save it, the field shows the session's name.
    const [draft, setDraft] = useState<string | null>(null);
    const name = canManage && draft !== null ? draft : session.name;
    const chosen = cleanName(name);
    const canSave = canManage && draft !== null && chosen !== "" && chosen !== session.name;
    const renaming = useChange();
    const closing = useChange();
    const [importOpen, setImportOpen] = useState(false);
    const [promptOpen, setPromptOpen] = useState(false);
    const [confirmingEnd, setConfirmingEnd] = useState(false);

    function saveName() {
        if (!canSave) return;
        void renaming.run(() => sessionLifecycle.rename(session, chosen), {
            failed: t("common.saveFailed"),
            succeeded: t("common.saved"),
        }).then((saved) => {
            if (saved) setDraft(null);
        });
    }

    function endSession() {
        void closing.run(
            () =>
                sessionLifecycle.close(sessionKey).then(() => {
                    setConfirmingEnd(false);
                    void navigate(`/recap/${encodeURIComponent(sessionKey)}`);
                }),
            { failed: t("session.closeFailed") },
        );
    }

    return (
        <div className="settings-session-tab">
            {!canManage && (
                <Alert
                    type="info"
                    showIcon
                    title={t("settings.onlyManagersManage")}
                    className="mb-24"
                />
            )}

            <Card title={t("session.sessionName")} className="settings-card mb-24">
                <Flex gap={8}>
                    <Input
                        size="large"
                        value={name}
                        onChange={({ target }) => setDraft(target.value === session.name ? null : target.value)}
                        placeholder={t("common.enterName")}
                        maxLength={MAX_NAME_LENGTH}
                        onPressEnter={saveName}
                        disabled={!canManage || renaming.pending}
                        aria-label={t("session.sessionName")}
                    />
                    {canManage && (
                        <Button
                            type="primary"
                            size="large"
                            onClick={saveName}
                            loading={renaming.pending}
                            disabled={!canSave}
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

            {canManage && <CoHostsCard session={session} />}

            <PartySettingsCard session={session} />

            {canManage && <ScreensCard session={session} />}

            <Card title={t("settings.evening")} className="settings-card">
                <SettingsAction label={t("recap.title")} help={t("recap.description")}>
                    <Button
                        icon={<BarChartOutlined />}
                        onClick={() => navigate(`/recap/${encodeURIComponent(sessionKey)}`)}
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
