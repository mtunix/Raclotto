import { DownloadOutlined, ShareAltOutlined } from "@ant-design/icons";
import { Button, Flex, message } from "antd";
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { SessionRecapDto } from "../../api/generated/model";
import { useChange } from "../../lib/api/useChange";
import { useLanguage } from "../../lib/language";
import { whenIdle } from "../../lib/whenIdle";
import { canShareFiles, saveFile, shareFile } from "../../shared/sharedFile";
import { drawRecapImage, type RecapImage } from "./recapImage";
import { recapImageContent, type RecapImageContent } from "./recapImageLayout";

// With the three seconds a photo may take, still within the five or so in which a tap opens the share sheet.
const CHECK_MS = 2000;
// A tap right after a refused one shares the same file, or a slow line would use up every tap with checking.
const TAP_AGAIN_MS = 10_000;

interface RecapImageButtonsProps {
    recap: SessionRecapDto;
    /** The recap as it is now; rejects when it can't be had. */
    refetch: () => Promise<SessionRecapDto>;
}

/**
 * Saves or shares the recap as an image; nothing while the session has no pan to name. An image with photos leaves
 * the app, so before each one the recap is asked for anew: a photo removed meanwhile isn't in it, and when there is
 * no answer in time none is.
 */
export function RecapImageButtons({ recap, refetch }: RecapImageButtonsProps) {
    const { t } = useTranslation();
    const language = useLanguage();
    const saving = useChange();
    const sharing = useChange();
    const [canShare] = useState(() => canShareFiles("image/png"));
    // By value: `t` is a new one when the signed-in user arrives, though the texts stay the same.
    const content = JSON.stringify(recapImageContent(recap, t, language));
    const drawnRef = useRef<Drawing | null>(null);
    // What the browser refused to share as the tap was too long ago; the next tap shares it as it is.
    const refusedRef = useRef<{ content: string; file: File; at: number } | null>(null);
    const shownRef = useRef(false);

    useEffect(() => {
        shownRef.current = true;
        return () => {
            shownRef.current = false;
        };
    }, []);

    /** What may be drawn now; it differs from `content` once a photo was removed or can't be asked about. */
    const checked = (): Promise<string> => {
        const shown = JSON.parse(content) as RecapImageContent;
        if (shown.cards.every(({ photo }) => photo === null)) return Promise.resolve(content);
        const withoutPhotos = JSON.stringify({ ...shown, cards: shown.cards.map((card) => ({ ...card, photo: null })) });
        const fresh = refetch().then(
            (now) => JSON.stringify(recapImageContent(now, t, language)),
            () => withoutPhotos,
        );
        const late = new Promise<string>((resolve) => setTimeout(resolve, CHECK_MS, withoutPhotos));
        return Promise.race([fresh, late]);
    };
    const drawAhead = useEffectEvent(() => {
        checked().then((now) => draw(drawnRef, now)).catch(() => {});
    });

    // The share sheet opens only shortly after the tap, so where there is one the image is ready before it.
    useEffect(() => {
        if (!canShare || content === NOTHING) return;
        return whenIdle(() => drawAhead());
    }, [canShare, content]);

    if (content === NOTHING) return null;

    /** `work`, whose failure is nobody's concern any more once the page was left. */
    const whileShown = <T,>(work: Promise<T>): Promise<T | undefined> =>
        work.catch((error: unknown) => {
            if (shownRef.current) throw error;
            return undefined;
        });

    const save = () =>
        saving.run(() => whileShown(checked().then((now) => draw(drawnRef, now)).then(({ file }) => saveFile(file))), { failed: t("recap.imageFailed") });

    const share = () => {
        const refused = refusedRef.current;
        refusedRef.current = null;
        const again = refused !== null && refused.content === content && Date.now() - refused.at < TAP_AGAIN_MS;
        const drawing: Promise<{ file: File }> = again ? Promise.resolve(refused) : checked().then((now) => draw(drawnRef, now));
        const open = ({ file }: { file: File }) =>
            shareFile(file).then((outcome) => {
                if (outcome !== "blocked" || !shownRef.current) return;
                refusedRef.current = { content, file, at: Date.now() };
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

// What `recapImageContent` gives as JSON while there is no pan to name.
const NOTHING = "null";

interface Drawing {
    /** As JSON, so the same texts and photos are the same drawing whenever they were asked for. */
    content: string;
    image: Promise<RecapImage>;
}

/** The image of `content`, drawn once; one that failed or lacks a font or a photo is drawn again the next time. */
function draw(drawnRef: RefObject<Drawing | null>, content: string): Promise<RecapImage> {
    if (drawnRef.current?.content === content) return drawnRef.current.image;
    const forget = () => {
        if (drawnRef.current === drawing) drawnRef.current = null;
    };
    const image = drawRecapImage(JSON.parse(content) as RecapImageContent).then(
        (made) => {
            if (!made.complete) forget();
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
