import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Modal, Switch, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { PersonalRecapDto } from "../../../api/generated/model";
import { useLanguage } from "../../../lib/language";
import { ImageButtons } from "../ImageButtons";
import { drawImage, type RecapImage } from "../recapImage";
import { PERSONAL_FONTS, layOutPersonal, personalImageContent, type PersonalImageContent } from "./personalImageLayout";
import styles from "./PersonalRecapView.module.css";

interface PersonalImageDialogProps {
    recap: PersonalRecapDto;
    open: boolean;
    onClose: () => void;
}

/** Shows somebody's evening as an image before it leaves the app. It names no ingredient unless they say so here. */
export function PersonalImageDialog({ recap, open, onClose }: PersonalImageDialogProps) {
    const { t } = useTranslation();
    return (
        <Modal open={open} onCancel={onClose} footer={null} title={t("myRecap.imageTitle")} width={420} centered destroyOnHidden>
            <Preview recap={recap} />
        </Modal>
    );
}

function Preview({ recap }: { recap: PersonalRecapDto }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const [withIngredients, setWithIngredients] = useState(false);
    // By value, as in RecapImageButtons.
    const content = JSON.stringify(personalImageContent(recap, withIngredients, t, language));
    const [shown, setShown] = useState<{ content: string; url: string } | null>(null);
    const [failed, setFailed] = useState(false);
    const drawnRef = useRef<{ content: string; image: Promise<RecapImage> } | null>(null);

    /** The image of `content`, drawn once unless that failed or lacked a font. */
    const make = (): Promise<RecapImage> => {
        if (drawnRef.current?.content === content) return drawnRef.current.image;
        const what = JSON.parse(content) as PersonalImageContent;
        const image = drawImage({ content: what, fonts: PERSONAL_FONTS, layOut: (measure, colors) => layOutPersonal(what, measure, colors) });
        const drawn = { content, image };
        const forget = () => {
            if (drawnRef.current === drawn) drawnRef.current = null;
        };
        drawnRef.current = drawn;
        image.then(({ complete }) => { if (!complete) forget(); }, forget);
        return image;
    };
    const drawNow = useEffectEvent(make);

    useEffect(() => {
        let wanted = true;
        let url: string | null = null;
        drawNow().then(
            ({ file }) => {
                if (!wanted) return;
                url = URL.createObjectURL(file);
                setShown({ content, url });
                setFailed(false);
            },
            () => { if (wanted) setFailed(true); },
        );
        return () => {
            wanted = false;
            if (url) URL.revokeObjectURL(url);
        };
    }, [content]);

    return (
        <>
            {shown?.content === content
                ? <img className={styles.preview} src={shown.url} alt={t("myRecap.preview")} />
                : <div className={styles.preview} aria-busy={!failed} />}
            {failed && <Typography.Paragraph type="danger" role="alert">{t("recap.imageFailed")}</Typography.Paragraph>}
            <label className={styles.choice}>
                <Switch checked={withIngredients} onChange={setWithIngredients} />
                {t("myRecap.showIngredients")}
            </label>
            <Typography.Paragraph type="secondary" className={styles.hint}>{t("myRecap.showIngredientsHint")}</Typography.Paragraph>
            <ImageButtons content={content} make={make} />
        </>
    );
}
