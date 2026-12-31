import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { SessionRecapDto } from "../../api/generated/model";
import { useLanguage } from "../../lib/language";
import { whenIdle } from "../../lib/whenIdle";
import { canShareFiles } from "../../shared/sharedFile";
import { ImageButtons } from "./ImageButtons";
import { drawRecapImage, type RecapImage } from "./recapImage";
import { recapImageContent, type RecapImageContent } from "./recapImageLayout";

// With the three seconds a photo may take, still within the five or so in which a tap opens the share sheet.
const CHECK_MS = 2000;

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
    const [canShare] = useState(() => canShareFiles("image/png"));
    // By value: `t` is a new one when the signed-in user arrives, though the texts stay the same.
    const content = JSON.stringify(recapImageContent(recap, t, language));
    const drawnRef = useRef<Drawing | null>(null);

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

    return <ImageButtons className="mb-24" content={content} make={() => checked().then((now) => draw(drawnRef, now))} />;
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
