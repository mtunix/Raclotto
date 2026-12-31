import { useState } from "react";
import { Button, Flex, Modal, QRCode, Typography } from "antd";
import { CopyOutlined, QrcodeOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { melt } from "../../palette";
import { copyToClipboard } from "../copyToClipboard";
import "./JoinLink.css";

/** A session's join code, which only its members and admins receive, and whether it takes guests now. */
interface Joinable {
    joinCode: string;
    active: boolean;
}

export const joinLink = (joinCode: string) => `${window.location.origin}/join/${encodeURIComponent(joinCode)}`;

/** The session's join link as a QR code to scan at the table, and as text, to copy where somebody `canCopy`. */
export function JoinQr({ joinCode, active, size = 240, canCopy = true }: Joinable & { size?: number; canCopy?: boolean }) {
    const { t } = useTranslation();
    const link = joinLink(joinCode);

    if (!active) {
        return <Typography.Text type="secondary">{t("join.closedSession")}</Typography.Text>;
    }
    return (
        <Flex vertical align="center" gap={8} className="join-qr">
            {/* SVG, not canvas: it stays sharp on a TV and renders without a canvas. */}
            {/* Dark on white on either scheme, in a quiet zone of four modules: many cameras read nothing else. */}
            <QRCode
                value={link}
                size={size}
                type="svg"
                bordered={false}
                color={melt.light.text}
                bgColor={melt.light.container}
                marginSize={4}
                className="join-qr-code"
            />
            <Flex align="center" gap={4} className="join-qr-link">
                <Typography.Text code ellipsis={canCopy} className={canCopy ? "join-qr-link-text" : "join-qr-link-whole"}>
                    {link}
                </Typography.Text>
                {canCopy && (
                    <Button
                        type="text"
                        icon={<CopyOutlined />}
                        aria-label={t("settings.copyToClipboard")}
                        onClick={() => void copyToClipboard(link, t)}
                    />
                )}
            </Flex>
        </Flex>
    );
}

export function JoinLinkButton({ joinCode, active }: Joinable) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);

    return (
        <>
            <Button
                type="default"
                icon={<QrcodeOutlined />}
                onClick={() => setOpen(true)}
                aria-label={t("join.inviteToTable")}
                className="join-link-button"
            >
                <span className="join-link-label">{t("join.invite")}</span>
            </Button>
            <Modal open={open} onCancel={() => setOpen(false)} footer={null} title={t("join.inviteToTable")} centered>
                <Typography.Paragraph type="secondary">{t("join.scanToJoin")}</Typography.Paragraph>
                <JoinQr joinCode={joinCode} active={active} size={280} />
            </Modal>
        </>
    );
}
