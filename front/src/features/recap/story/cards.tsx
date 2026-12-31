import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { IngredientDto, PanDto, PersonalRecapDto } from "../../../api/generated/model";
import { formatDate, formatNumber, formatRating, useLanguage } from "../../../lib/language";
import { displayName } from "../../../shared/displayName";
import { IngredientArt } from "../../../shared/ingredientArt/IngredientArt";
import { PaperPicture } from "../../../shared/ingredientArt/PaperPicture";
import { filledPan } from "../../generation/stage/filledPan";
import { type Chapter, inOrder } from "./chapters";
import styles from "./Story.module.css";

/** What stands on each card, where its scenery leaves room (`scenery.ts`). Screen readers get the same from `EveningText`. */

const Label = ({ children, tilt = -1.5, className = "" }: { children: ReactNode; tilt?: number; className?: string }) => (
    <span className={`${styles.label} ${className}`} style={{ rotate: `${tilt}deg` }}><span className={styles.scrap}>{children}</span></span>
);

const PanPicture = ({ pan }: { pan: PanDto }) => (
    <PaperPicture drawing={filledPan(inOrder(pan), pan.highlights.includes("golden_pan"))} className={styles.panPicture} />
);

const MOST_NAMED = 6;

/** The names of what is in the pan, a few at most: the text has them all. */
function Names({ pan }: { pan: PanDto }) {
    const { t } = useTranslation();
    const ingredients = inOrder(pan);
    // One more name takes no more room than saying that there is one more.
    const named = ingredients.length > MOST_NAMED + 1 ? ingredients.slice(0, MOST_NAMED) : ingredients;
    const others = ingredients.length - named.length;
    return (
        <span className={styles.names}>
            {named.map(({ name }) => displayName(name, t)).join("\u00a0· ")}
            {others > 0 && ` ${t("myRecap.andOthers", { count: others })}`}
        </span>
    );
}

function Opening({ recap }: { recap: PersonalRecapDto }) {
    const { t } = useTranslation();
    const language = useLanguage();
    return (
        <div className={styles.opening}>
            <p className={styles.title}>{recap.session.active ? t("myRecap.titleSoFar") : t("myRecap.title")}</p>
            <Label><b className={styles.name}>{recap.session.name}</b></Label>
            <Label tilt={1.5}>{formatDate(recap.session.timestamp, language, { dateStyle: "long" })}</Label>
        </div>
    );
}

function First({ pan }: { pan: PanDto }) {
    const { t } = useTranslation();
    return (
        <div className={styles.first}>
            <p className={styles.title}>{t("myRecap.first")}</p>
            <PanPicture pan={pan} />
            <Label className={styles.onCloth}>
                <b className={styles.name}>{displayName(pan.name, t)}</b>
                <Names pan={pan} />
            </Label>
        </div>
    );
}

function Pans({ count, ingredients, noneTwice }: Extract<Chapter, { kind: "pans" }>) {
    const { t } = useTranslation();
    const language = useLanguage();
    return (
        <div className={styles.pans}>
            <p className={styles.figure}>{formatNumber(count, language)}</p>
            <p className={styles.title}>{t("myRecap.pans", { count })}</p>
            {ingredients > 0 && <p>{t("myRecap.differentIngredients", { count: ingredients })}{noneTwice && ` ${t("myRecap.noneTwice")}`}</p>}
        </div>
    );
}

function Top({ ingredients }: Extract<Chapter, { kind: "top" }>) {
    const { t } = useTranslation();
    return (
        <div className={styles.top}>
            <p className={styles.title}>{t("myRecap.top")}</p>
            <ul className={styles.topList}>
                {ingredients.map(({ ingredient, pan_count }) => (
                    <li key={ingredient.id} style={{ "--share": pan_count / ingredients[0].pan_count } as React.CSSProperties}>
                        <IngredientArt ingredient={ingredient} className={styles.topPicture} />
                        <span className={styles.topName}>{displayName(ingredient.name, t)}</span>
                        <b className={styles.topCount}>{t("myRecap.times", { count: pan_count })}</b>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Pair({ first, second, count }: Extract<Chapter, { kind: "pair" }>) {
    const { t } = useTranslation();
    const hung = (ingredient: IngredientDto, side: string) => (
        <span className={`${styles.hung} ${side}`}>
            <span className={styles.photo}>
                <IngredientArt ingredient={ingredient} />
                <b className={styles.photoName}>{displayName(ingredient.name, t)}</b>
            </span>
        </span>
    );
    return (
        <div className={styles.pair}>
            <div className={styles.line}>{hung(first, styles.left)}{hung(second, styles.right)}</div>
            <p className={styles.title}>{t("myRecap.pair")}</p>
            <p>{t("myRecap.pairTogether", { count })}</p>
        </div>
    );
}

/** As many as a heap can show; what is below it nobody sees anyway. */
const MOST_HEAPED = 14;

function Heap({ ingredients }: { ingredients: IngredientDto[] }) {
    const shown = ingredients.slice(0, MOST_HEAPED);
    const size = shown.length <= 3 ? 40 : shown.length <= 7 ? 32 : 25;
    // Rows from the bottom up, each a little narrower than the one it lies on.
    const base = Math.ceil((Math.sqrt(8 * shown.length + 1) - 1) / 2);
    const rows: IngredientDto[][] = [];
    for (let taken = 0, wide = base; taken < shown.length; taken += wide, wide = Math.max(1, wide - 1)) rows.push(shown.slice(taken, taken + wide));
    return (
        <div className={styles.heap}>
            {[...rows].reverse().map((row) => (
                <div key={row[0].id} className={styles.heapRow} style={{ "--size": `${size}%` } as React.CSSProperties}>
                    {row.map((ingredient, index) => (
                        <span key={ingredient.id} style={{ rotate: `${(((ingredient.id + index) * 47) % 50) - 25}deg` }}><IngredientArt ingredient={ingredient} /></span>
                    ))}
                </div>
            ))}
        </div>
    );
}

function Largest({ pan, isFirst }: Extract<Chapter, { kind: "largest" }>) {
    const { t } = useTranslation();
    return (
        <div className={styles.largest}>
            <Heap ingredients={inOrder(pan)} />
            <p className={styles.title}>{t("myRecap.largest")}</p>
            <p className={styles.name}>{t("myRecap.atOnce", { count: pan.ingredients.length })}</p>
            <p className={styles.panName}>{isFirst ? t("myRecap.largestWasFirst") : displayName(pan.name, t)}</p>
        </div>
    );
}

function Extras({ cheese, golden }: Extract<Chapter, { kind: "extras" }>) {
    const { t } = useTranslation();
    return (
        <div className={styles.extras}>
            <p className={styles.title}>{t("myRecap.extras")}</p>
            {cheese > 0 && <p>{t("myRecap.cheese", { count: cheese })}</p>}
            {golden > 0 && <p>{t("myRecap.golden", { count: golden })}</p>}
        </div>
    );
}

function Favorite({ pan, stars }: Extract<Chapter, { kind: "favorite" }>) {
    const { t } = useTranslation();
    const language = useLanguage();
    return (
        <div className={styles.favorite}>
            <p className={styles.title}>{t("myRecap.favorite")}</p>
            <PanPicture pan={pan} />
            <Label tilt={-2}>
                <b className={styles.name}>{displayName(pan.name, t)}</b>
                <span className={styles.names}>{t("myRecap.favoriteStars", { stars: formatRating(stars, language) })}</span>
            </Label>
        </div>
    );
}

function Table({ place, of, xp, ratings }: Extract<Chapter, { kind: "table" }>) {
    const { t } = useTranslation();
    const language = useLanguage();
    return (
        <div className={styles.table}>
            <p className={styles.medal}>
                {place === null
                    ? <span className={styles.title}>{t("myRecap.table")}</span>
                    : <span className={styles.figure}>{formatNumber(place, language)}</span>}
            </p>
            {place !== null && <p className={styles.title}>{t("myRecap.place", { place: formatNumber(place, language), count: of })}</p>}
            {xp > 0 && <p className={styles.name}>{t("myRecap.xp", { xp: formatNumber(xp, language) })}</p>}
            {ratings > 0 && <p>{t("recap.ratingsGivenCount", { count: ratings })}</p>}
        </div>
    );
}

function Closing({ recap }: { recap: PersonalRecapDto }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const figures: [string, string][] = [
        [t("recap.pans"), formatNumber(recap.pan_count, language)],
        [t("myRecap.ingredients"), formatNumber(recap.ingredient_count, language)],
        ["XP", formatNumber(recap.xp, language)],
        [t("recap.ratingsGiven"), formatNumber(recap.ratings_given, language)],
    ];
    return (
        <div className={styles.closing}>
            <span className={styles.slip}>
                <span className={styles.slipPaper}>
                    <span className={styles.title}>{recap.session.active ? t("myRecap.closingSoFar") : t("myRecap.closing")}</span>
                    {figures.map(([label, figure]) => <span key={label} className={styles.entry}><span>{label}</span><b>{figure}</b></span>)}
                </span>
            </span>
        </div>
    );
}

export function CardContent({ chapter, recap }: { chapter: Chapter; recap: PersonalRecapDto }) {
    switch (chapter.kind) {
        case "opening": return <Opening recap={recap} />;
        case "first": return <First pan={chapter.pan} />;
        case "pans": return <Pans {...chapter} />;
        case "top": return <Top {...chapter} />;
        case "pair": return <Pair {...chapter} />;
        case "largest": return <Largest {...chapter} />;
        case "extras": return <Extras {...chapter} />;
        case "favorite": return <Favorite {...chapter} />;
        case "table": return <Table {...chapter} />;
        case "closing": return <Closing recap={recap} />;
    }
}
