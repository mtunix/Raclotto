import { useState } from "react";
import { Button, Flex, Radio, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { sendCheer } from "../../../api/generated/endpoints/sessions/sessions";
import { CheerBodyGreeting } from "../../../api/generated/model";
import { report } from "../../../lib/api/changes";
import { useChange } from "../../../lib/api/useChange";
import { useCurrentSession } from "../../../shared/currentSession";
import { DashboardCard } from "./DashboardCard";
import "./CheersCard.css";

/**
 * A greeting for another table of the party, one tap each; nothing for whoever may not send one or without a table to
 * hear it. It says how that went itself: a toast or a list that opens wouldn't show while the dashboard fills the screen.
 */
export function CheersCard() {
    const { t } = useTranslation();
    const session = useCurrentSession();
    const [chosen, setChosen] = useState<number | null>(null);
    const [said, setSaid] = useState<{ text: string; failed: boolean } | null>(null);
    const { pending, run } = useChange();

    const others = (session.party?.sessions ?? []).filter(({ id, active }) => active && id !== session.id);
    const other = others.find(({ id }) => id === chosen) ?? others.at(0);
    if (!session.active || !session.may_cheer || other === undefined) return null;
    const { id: to_session_id, name: place } = other;

    function send(greeting: CheerBodyGreeting) {
        if (pending) return;
        setSaid({ text: t("cheers.sending"), failed: false });
        void run(() => sendCheer(session.id, { to_session_id, greeting }), {
            failed: t("cheers.failed"),
            byStatus: { 429: t("cheers.tooSoon") },
            showFailure: (text) => setSaid({ text, failed: true }),
        }).then((sent) => {
            if (!sent) return;
            setSaid({ text: t("cheers.sent", { place }), failed: false });
            void report({ type: "cheerSent" });
        });
    }

    return (
        <DashboardCard title={t("cheers.title")}>
            {others.length > 1 ? (
                <Radio.Group
                    aria-label={t("cheers.to")}
                    className="cheers-places"
                    value={to_session_id}
                    onChange={(event) => setChosen(event.target.value as number)}
                    options={others.map(({ id, name }) => ({ value: id, label: name }))}
                />
            ) : (
                <Typography.Paragraph type="secondary" className="cheers-place">{t("cheers.toOnly", { place })}</Typography.Paragraph>
            )}
            <Flex wrap="wrap" gap={8}>
                {Object.values(CheerBodyGreeting).map((each) => (
                    <Button key={each} size="large" onClick={() => send(each)}>
                        {t(`events.cheer.greetings.${each}`)}
                    </Button>
                ))}
            </Flex>
            <div role="status" className="cheers-said">
                {said && <Typography.Text type={said.failed ? "danger" : "secondary"}>{said.text}</Typography.Text>}
            </div>
        </DashboardCard>
    );
}
