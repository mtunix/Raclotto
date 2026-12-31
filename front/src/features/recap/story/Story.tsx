import { type CSSProperties, type MouseEvent, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeftOutlined, ArrowRightOutlined, CaretRightOutlined, CheckOutlined, CloseOutlined, PauseOutlined, PictureOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { usePrefersDark } from "../../../AppTheme";
import type { PersonalRecapDto } from "../../../api/generated/model";
import { LAMP, inLight } from "../../generation/bandit/art/papers";
import { type Job, type PaintShop, openPaintShop } from "../../generation/bandit/paintShop";
import { CardContent } from "./cards";
import type { Chapter, ChapterKind } from "./chapters";
import { type Card, sceneryOf } from "./scenery";
import styles from "./Story.module.css";
import { TURN_MS, useStory } from "./useStory";

/** The cards whose sheet is dark, with light ink on it. */
const DARK: ReadonlySet<ChapterKind> = new Set(["largest", "extras"]);
/** Sizes go up in steps, so that a window being resized doesn't have everything painted anew. */
const STEP = 24;
/** Large quiet papers need no more pixels, and a phone feels them. */
const FINENESS = 1.5;

interface StoryProps {
    recap: PersonalRecapDto;
    chapters: Chapter[];
    /** Something lies over it. */
    covered: boolean;
    /** The click in the text that led back here, whose button is gone and the focus with it. */
    cameBack: { detail: number } | null;
    onShowAll: () => void;
    onImage: () => void;
    /** Back to where it was opened. */
    onClose: () => void;
}

/** A personal recap as a story: one card after the other, over the whole page. */
export function Story({ recap, chapters, covered, cameBack, onShowAll, onImage, onClose }: StoryProps) {
    const { t } = useTranslation();
    // By its kind: a recap that comes in anew may have a chapter more before it.
    const [kind, setKind] = useState<ChapterKind>("opening");
    const at = Math.max(0, chapters.findIndex((chapter) => chapter.kind === kind));
    const chapter = chapters[at];
    const isLast = at === chapters.length - 1;
    const turn = (by: 1 | -1) => setKind(chapters[Math.min(chapters.length - 1, Math.max(0, at + by))].kind);
    const { stage, still, turning, moving, paused, scrolls, focusFor, togglePause } = useStory({ card: chapter.kind, isLast, covered, turn, close: onClose });
    const nextRef = useRef<HTMLButtonElement>(null);
    const startAgain = (event: MouseEvent) => {
        setKind(chapters[0].kind);
        // The button leaves with its card, and must not take the focus along.
        focusFor(event, nextRef.current);
    };
    const showAllRef = useRef<HTMLButtonElement>(null);
    const takeFocus = useEffectEvent(() => {
        if (cameBack) focusFor(cameBack, showAllRef.current);
    });
    useEffect(() => takeFocus(), []);
    const { sheetRef, sceneryFor } = useScenery(chapters, at);
    // On a low screen a card is higher than its place and scrolls; the next one starts at its top.
    const scrollerRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
    }, [chapter.kind]);

    return (
        <div className={styles.story} {...stage}>
            <div className={styles.stage} data-dark={DARK.has(chapter.kind) || undefined}>
                {/* Where the card is higher than its place, some browsers let the keyboard stop here to scroll it. */}
                <div ref={scrollerRef} className={styles.scroller} role="group" aria-label={t("myRecap.card", { number: at + 1, of: chapters.length })}>
                    <div ref={sheetRef} className={styles.sheet}>
                        <div key={chapter.kind} className={styles.card} data-kind={chapter.kind} data-odd={at % 2 === 1 || undefined} style={sceneryFor(chapter)} aria-hidden>
                            <CardContent chapter={chapter} recap={recap} />
                        </div>
                        {isLast && (
                            <div className={styles.ways}>
                                <button type="button" className={`${styles.paperButton} ${styles.main}`} onClick={onImage}><PictureOutlined aria-hidden />{t("myRecap.image")}</button>
                                <button type="button" className={styles.paperButton} onClick={startAgain}>{t("myRecap.again")}</button>
                            </div>
                        )}
                    </div>
                </div>
                <div className={styles.bar}>
                    <div className={styles.segments} aria-hidden>
                        {chapters.map((each, index) => (
                            <span key={each.kind} className={styles.segment} data-done={index < at || (index === at && !turning) || undefined}>
                                {index === at && turning && <span key={scrolls} className={styles.passing} style={{ animationDuration: `${TURN_MS}ms`, animationPlayState: moving ? "running" : "paused" }} />}
                            </span>
                        ))}
                    </div>
                    <div className={styles.controls}>
                        <button ref={showAllRef} type="button" className={styles.textButton} onClick={onShowAll}><UnorderedListOutlined aria-hidden />{t("myRecap.showAll")}</button>
                        <span className={styles.space} />
                        {!still && (
                            <button type="button" className={styles.iconButton} aria-label={paused ? t("myRecap.play") : t("myRecap.pause")} onClick={togglePause}>
                                {paused ? <CaretRightOutlined aria-hidden /> : <PauseOutlined aria-hidden />}
                            </button>
                        )}
                        <button type="button" className={styles.iconButton} aria-label={t("myRecap.close")} onClick={onClose}><CloseOutlined aria-hidden /></button>
                    </div>
                </div>
                <div className={styles.turns}>
                    {/* Neither is ever switched off: that would swallow the focus of whoever pages with it. */}
                    <button type="button" className={styles.iconButton} aria-label={t("myRecap.previous")} aria-disabled={at === 0} onClick={() => turn(-1)}><ArrowLeftOutlined aria-hidden /></button>
                    <span aria-hidden>{at + 1} / {chapters.length}</span>
                    <button ref={nextRef} type="button" className={styles.iconButton} aria-label={isLast ? t("myRecap.close") : t("myRecap.next")} onClick={() => (isLast ? onClose() : turn(1))}>
                        {isLast ? <CheckOutlined aria-hidden /> : <ArrowRightOutlined aria-hidden />}
                    </button>
                </div>
            </div>
        </div>
    );
}

/** The cards' papers: the one shown is painted first, then the next. Until then a card has the colour of its sheet. */
function useScenery(chapters: Chapter[], at: number) {
    const sheetRef = useRef<HTMLDivElement>(null);
    const [shop] = useState<PaintShop>(openPaintShop);
    const [size, setSize] = useState<Card | null>(null);
    const night = usePrefersDark();

    useLayoutEffect(() => {
        const sheet = sheetRef.current;
        if (!sheet) return undefined;
        const observer = new ResizeObserver(([{ contentRect }]) => {
            const [width, height] = [contentRect.width, contentRect.height].map((length) => Math.ceil(length / STEP) * STEP);
            if (width > 0 && height > 0) setSize((known) => (known?.width === width && known.height === height ? known : { width, height }));
        });
        observer.observe(sheet);
        return () => observer.disconnect();
    }, []);
    // Pictures of another size or light are of no more use.
    useEffect(() => () => shop.close(), [shop, size, night]);

    const jobFor = (chapter: Chapter, { width, height }: Card): Job => {
        const { key, draw } = sceneryOf(chapter, { width, height });
        return {
            key: `${key}:${width}x${height}:${night}`,
            draw: () => inLight(draw(), night ? LAMP : undefined),
            box: { x: 0, y: 0, width, height },
            fineness: Math.min(FINENESS, Math.max(1, window.devicePixelRatio)),
        };
    };
    const [current, next] = [chapters[at], chapters.at(at + 1)];
    useEffect(() => {
        if (!size) return;
        shop.order(jobFor(current, size), 0);
        if (next) shop.order(jobFor(next, size), 1);
    });

    // Asked for by address, so the page renders anew once it is painted.
    const url = useSyncExternalStore(shop.subscribe, () => size && shop.painted(jobFor(current, size).key)?.url);
    return { sheetRef, sceneryFor: (chapter: Chapter): CSSProperties | undefined => (chapter === current && url ? { backgroundImage: `url(${url})` } : undefined) };
}
