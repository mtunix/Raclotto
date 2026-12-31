import { CameraOutlined, DeleteOutlined, PictureOutlined } from "@ant-design/icons";
import { Button, Modal, Spin, Typography } from "antd";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PanDto } from "../../../api/generated/model";
import { useAuthStore } from "../../../AuthSlice";
import { useChange } from "../../../lib/api/useChange";
import { canPhotographPan, canRemovePhoto } from "../../../model/permissions";
import { displayName } from "../../../shared/displayName";
import { PICTURE_TYPES } from "../../../shared/ProfilePictureManager/pictureFile";
import "../../../shared/PanCard/PanCardPhoto.css";
import { putPhoto, removePhoto } from "../panPhoto";
import { shrinkPhoto } from "../photoFile";

/**
 * The camera on a pan card, for whoever may add its photo or remove it. Its dialog says who will see the photo;
 * closing it stops nothing that is underway. Removing asks first, as deleting the pan does.
 */
export function PanPhotoButton({ pan }: { pan: PanDto }) {
    const { t } = useTranslation();
    const user = useAuthStore((state) => state.user);
    const [open, setOpen] = useState(false);
    const [removed, setRemoved] = useState(false);
    const cameraRef = useRef<HTMLInputElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const [modal, contextHolder] = Modal.useModal();
    const preparing = useChange();
    const uploading = useChange();
    const removing = useChange();
    const pending = preparing.pending || uploading.pending || removing.pending;
    const canAdd = canPhotographPan(user, pan);
    const canRemove = canRemovePhoto(pan);

    if (!canAdd && !canRemove) return removed ? <RemovedNote /> : null;

    function add(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        // So picking the same file again counts as a change.
        event.target.value = "";
        if (!file) return;
        const shrinking = shrinkPhoto(file);
        // Two steps, as each fails with a text of its own.
        void preparing.run(() => shrinking, { failed: t("panPhoto.unreadable") }).then((readable) => {
            if (!readable) return;
            void uploading.run(() => shrinking.then((photo) => putPhoto(pan, photo)), {
                failed: t("panPhoto.failed"),
                succeeded: t("panPhoto.saved"),
            }).then(closeIf);
        });
    }

    const remove = () =>
        removing.run(() => removePhoto(pan), { failed: t("panPhoto.failed"), succeeded: t("panPhoto.removed") }).then((done) => {
            if (done) setRemoved(true);
            closeIf(done);
        });

    function confirmRemove() {
        void modal.confirm({
            title: t("panPhoto.removeConfirmTitle", { name: displayName(pan.name, t) }),
            content: t("panPhoto.removeConfirmMessage"),
            okText: t("panPhoto.removeConfirm"),
            okButtonProps: { danger: true },
            cancelText: t("common.cancel"),
            focusable: { autoFocusButton: "cancel" },
            mask: { closable: false },
            onOk: remove,
        });
    }

    function closeIf(done: boolean) {
        if (done) setOpen(false);
    }

    const progress = preparing.pending ? t("panPhoto.preparing") : uploading.pending ? t("panPhoto.uploading") : "";

    return (
        <>
            {contextHolder}
            <Button
                type="text"
                className="pan-card-button"
                size="small"
                icon={<CameraOutlined />}
                loading={pending}
                aria-label={t("panPhoto.title")}
                title={t("panPhoto.title")}
                onClick={() => setOpen(true)}
            />
            <Modal title={t("panPhoto.title")} open={open} onCancel={() => setOpen(false)} footer={null} width={420}>
                <div className="stack-16">
                    {pan.photo && <img src={pan.photo} alt={t("panPhoto.alt", { name: displayName(pan.name, t) })} className="pan-photo-whole pan-photo-current" />}
                    {canAdd && (
                        <>
                            <Typography.Text>{t("panPhoto.notice")}</Typography.Text>
                            <div role="status" className="pan-photo-progress">
                                {progress && <><Spin size="small" /> {progress}</>}
                            </div>
                            <div className="stack-8 full-width">
                                <input ref={cameraRef} type="file" accept={PICTURE_TYPES.join(",")} capture="environment" onChange={add} hidden />
                                <input ref={fileRef} type="file" accept={PICTURE_TYPES.join(",")} onChange={add} hidden />
                                <Button type="primary" icon={<CameraOutlined />} disabled={pending} onClick={() => cameraRef.current?.click()} block>
                                    {t("panPhoto.take")}
                                </Button>
                                <Button icon={<PictureOutlined />} disabled={pending} onClick={() => fileRef.current?.click()} block>
                                    {t("panPhoto.choose")}
                                </Button>
                            </div>
                        </>
                    )}
                    {canRemove && (
                        <Button danger icon={<DeleteOutlined />} disabled={pending} onClick={confirmRemove} block>
                            {t("panPhoto.remove")}
                        </Button>
                    )}
                </div>
            </Modal>
        </>
    );
}

/** Takes the camera's place, and the keyboard with it, once there is no photo left for this user to remove. */
function RemovedNote() {
    const { t } = useTranslation();
    const noteRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        // Unless the user has gone on to something else.
        if (document.activeElement === document.body) noteRef.current?.focus();
    }, []);

    return <span ref={noteRef} tabIndex={-1} className="pan-photo-removed">{t("panPhoto.removed")}</span>;
}
