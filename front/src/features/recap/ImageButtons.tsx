import { DownloadOutlined, ShareAltOutlined } from "@ant-design/icons";
import { Button, Flex, message } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useChange } from "../../lib/api/useChange";
import { canShareFiles, saveFile, shareFile } from "../../shared/sharedFile";

// A tap right after a refused one shares the same file, or a slow line would use up every tap with checking.
const TAP_AGAIN_MS = 10_000;

interface ImageButtonsProps {
    /** What the image says, to tell one from the next. */
    content: string;
    /** The image as it is now. */
    make: () => Promise<{ file: File }>;
    className?: string;
}

/** Saves an image made in the browser, or shares it where the browser can. */
export function ImageButtons({ content, make, className }: ImageButtonsProps) {
    const { t } = useTranslation();
    const saving = useChange();
    const sharing = useChange();
    const [canShare] = useState(() => canShareFiles("image/png"));
    // What the browser refused to share as the tap was too long ago; the next tap shares it as it is.
    const refusedRef = useRef<{ content: string; file: File; at: number } | null>(null);
    const shownRef = useRef(false);

    useEffect(() => {
        shownRef.current = true;
        return () => {
            shownRef.current = false;
        };
    }, []);

    /** `work`, whose failure is nobody's concern any more once the page was left. */
    const whileShown = <T,>(work: Promise<T>): Promise<T | undefined> =>
        work.catch((error: unknown) => {
            if (shownRef.current) throw error;
            return undefined;
        });

    const save = () => saving.run(() => whileShown(make().then(({ file }) => saveFile(file))), { failed: t("recap.imageFailed") });

    const share = () => {
        const refused = refusedRef.current;
        refusedRef.current = null;
        const again = refused !== null && refused.content === content && Date.now() - refused.at < TAP_AGAIN_MS;
        const drawing: Promise<{ file: File }> = again ? Promise.resolve(refused) : make();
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
        <Flex wrap="wrap" gap={8} className={className}>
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
