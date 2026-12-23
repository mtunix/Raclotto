import { PictureOutlined } from "@ant-design/icons";
import { Modal } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PanDto } from "../../api/generated/model";
import { displayName } from "../displayName";
import "./PanCardPhoto.css";

/** A pan's photo on its card, cropped, in a space that is there before it loads; a tap shows all of it. */
export function PanCardPhoto({ pan }: { pan: Pick<PanDto, "name" | "photo"> }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    // By its address: a new photo gets its own try.
    const [failed, setFailed] = useState<string | null>(null);
    const { photo } = pan;
    if (photo === null) return null;

    if (failed === photo) {
        // Offline for a moment, or removed since the page was loaded.
        return (
            <button type="button" className="pan-photo pan-photo-missing" onClick={() => setFailed(null)}>
                <PictureOutlined aria-hidden />
                {t("panPhoto.notLoaded")}
            </button>
        );
    }

    const name = displayName(pan.name, t);
    const alt = t("panPhoto.alt", { name });
    return (
        <>
            <button type="button" className="pan-photo" onClick={() => setOpen(true)}>
                <img src={photo} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(photo)} />
            </button>
            <Modal title={name} open={open} onCancel={() => setOpen(false)} footer={null} width="fit-content" centered>
                <img src={photo} alt={alt} className="pan-photo-whole" />
            </Modal>
        </>
    );
}
