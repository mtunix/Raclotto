import { useEffect, useRef, useState } from "react";
import { Button, Card, Flex, Input, Typography, type InputRef } from "antd";
import { DesktopOutlined, DisconnectOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { useListDisplays } from "../../../api/generated/endpoints/displays/displays";
import type { DisplayDto, SessionDto } from "../../../api/generated/model";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { useChange } from "../../../lib/api/useChange";
import { formatDateTime, formatWhen, useLanguage } from "../../../lib/language";
import { ConfirmDeleteButton } from "../../../shared/ConfirmDeleteButton";
import { ItemList, ItemMeta, ItemRow } from "../../../shared/ItemList/ItemList";
import { SCREENS, screens, tvAddress } from "../screens";

/** The screens that show `session`'s dashboard without anybody signed in, for whoever manages it. */
export function ScreensCard({ session }: { session: SessionDto }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const { hash } = useLocation();
    const fieldRef = useRef<InputRef>(null);
    const { data: displays = [], isLoading, error } = useListDisplays({ session_key: session.key }, { swr: { onErrorRetry } });
    const [code, setCode] = useState("");
    const [refused, setRefused] = useState<string | null>(null);
    const pairing = useChange();
    const unpairing = useChange();

    useEffect(() => {
        if (hash !== `#${SCREENS}`) return;
        fieldRef.current?.focus({ preventScroll: true });
        fieldRef.current?.input?.scrollIntoView({ block: "center" });
    }, [hash]);

    function pair() {
        if (!code.trim()) return;
        setRefused(null);
        void pairing.run(() => screens.pair(session, code).then(() => setCode("")), {
            failed: t("display.pairFailed"),
            succeeded: t("display.paired"),
            showFailure: setRefused,
        });
    }

    function unpair(display: DisplayDto) {
        void unpairing.run(() => screens.unpair(session, display), {
            failed: t("display.unpairFailed"),
            succeeded: t("display.unpaired"),
        });
    }

    return (
        <Card title={t("display.screens")} className="settings-card mb-24">
            <div className="settings-description">{t("display.description", { address: tvAddress() })}</div>

            <Flex gap={8} wrap="wrap">
                <Input
                    ref={fieldRef}
                    size="large"
                    className="settings-pairing-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    onPressEnter={pair}
                    placeholder={t("display.code")}
                    aria-label={t("display.code")}
                    status={refused ? "error" : undefined}
                    maxLength={MAX_TYPED}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                />
                <Button type="primary" size="large" onClick={pair} loading={pairing.pending} disabled={!code.trim()}>
                    {t("display.pair")}
                </Button>
            </Flex>
            <div role="alert" className="mb-16">
                {refused && <Typography.Text type="danger" className="settings-pairing-refused">{refused}</Typography.Text>}
            </div>
            <ItemList
                loading={isLoading}
                items={displays}
                rowKey={(display) => display.id}
                empty={<Typography.Text type="secondary">{error ? t("display.loadFailed") : t("display.none")}</Typography.Text>}
                renderItem={(display) => {
                    const when = formatWhen(display.paired_at, language);
                    const at = formatDateTime(display.paired_at, language);
                    const how = display.paired_by
                        ? t("display.pairedBy", { when, name: display.paired_by.name })
                        : t("display.pairedAt", { when });
                    return (
                        <ItemRow
                            actions={
                                <ConfirmDeleteButton
                                    onConfirm={() => unpair(display)}
                                    icon={<DisconnectOutlined />}
                                    label={`${t("display.unpair")}: ${at}, ${how}`}
                                />
                            }
                        >
                            <ItemMeta avatar={<DesktopOutlined />} title={<time dateTime={display.paired_at}>{at}</time>} description={how} />
                        </ItemRow>
                    );
                }}
            />
        </Card>
    );
}

/** Room for the spaces and dashes people type into six characters; the server leaves them out. */
const MAX_TYPED = 20;
