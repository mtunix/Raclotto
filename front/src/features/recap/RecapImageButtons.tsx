import { DownloadOutlined, ShareAltOutlined } from "@ant-design/icons";
import { Button, Flex, message } from "antd";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { SessionRecapDto } from "../../api/generated/model";
import { useChange } from "../../lib/api/useChange";
import { useLanguage } from "../../lib/language";
import { whenIdle } from "../../lib/whenIdle";
import { canShareFiles, saveFile, shareFile } from "../../shared/sharedFile";
import { drawRecapImage, type RecapImage } from "./recapImage";
import { recapImageContent, type RecapImageContent } from "./recapImageLayout";

/** Saves or shares the recap as an image; nothing while the session has no pan to name. */
export function RecapImageButtons({ recap }: { recap: SessionRecapDto }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const saving = useChange();
    const sharing = useChange();
    const [canShare] = useState(() => canShareFiles("image/png"));
    // By value: `t` is a new one when the signed-in user arrives, though the texts stay the same.
    const texts = JSON.stringify(recapImageContent(recap, t, language));
    const content = useMemo(() => JSON.parse(texts) as RecapImageContent | null, [texts]);
    const drawnRef = useRef<Drawing | null>(null);
    // What the browser refused to share as the tap was too long ago; the next tap shares it as it is.
    const refusedRef = useRef<{ content: RecapImageContent; file: File } | null>(null);
    const shownRef = useRef(false);

    useEffect(() => {
        shownRef.current = true;
        return () => {
            shownRef.current = false;
        };
    }, []);

    // The share sheet opens only shortly after the tap, so where there is one the image is ready before it.
    useEffect(() => {
        if (!canShare || !content) return;
        return whenIdle(() => {
            draw(drawnRef, content).catch(() => {});
        });
    }, [canShare, content]);

    if (!content) return null;

    /** `work`, whose failure is nobody's concern any more once the page was left. */
    const whileShown = <T,>(work: Promise<T>): Promise<T | undefined> =>
        work.catch((error: unknown) => {
            if (shownRef.current) throw error;
            return undefined;
        });

    const save = () =>
        saving.run(() => whileShown(draw(drawnRef, content).then(({ file }) => saveFile(file))), { failed: t("recap.imageFailed") });

    const share = () => {
        const refused = refusedRef.current;
        refusedRef.current = null;
        const drawing: Promise<{ file: File }> = refused?.content === content ? Promise.resolve(refused) : draw(drawnRef, content);
        const open = ({ file }: { file: File }) =>
            shareFile(file).then((outcome) => {
                if (outcome !== "blocked" || !shownRef.current) return;
                refusedRef.current = { content, file };
                void message.info(t("recap.imageReady"));
            });
        // Two steps, as each fails with a text of its own.
        return sharing
            .run(() => whileShown(drawing), { failed: t("recap.imageFailed") })
            .then((drawn) => {
                if (drawn && shownRef.current) {
                    void sharing.run(() => whileShown(drawing.then(open)), { failed: t("recap.shareFailed") });
                }
            });
    };

    return (
        <Flex wrap="wrap" gap={8} className="mb-24">
            <Button icon={<DownloadOutlined />} loading={saving.pending} onClick={() => void save()}>
                {t("recap.saveImage")}
            </Button>
            {canShare && (
                <Button icon={<ShareAltOutlined />} loading={sharing.pending} onClick={() => void share()}>
                    {t("recap.shareImage")}
                </Button>
            )}
        </Flex>
    );
}

interface Drawing {
    content: RecapImageContent;
    image: Promise<RecapImage>;
}

/** The image of `content`, drawn once; one that failed or lacks a font is drawn again the next time. */
function draw(drawnRef: RefObject<Drawing | null>, content: RecapImageContent): Promise<RecapImage> {
    if (drawnRef.current?.content === content) return drawnRef.current.image;
    const forget = () => {
        if (drawnRef.current === drawing) drawnRef.current = null;
    };
    const image = drawRecapImage(content).then(
        (made) => {
            if (!made.inOwnFonts) forget();
            return made;
        },
        (error: unknown) => {
            forget();
            throw error;
        },
    );
    const drawing: Drawing = { content, image };
    drawnRef.current = drawing;
    return image;
}
