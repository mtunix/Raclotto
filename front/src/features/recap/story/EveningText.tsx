import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import type { PersonalRecapDto } from "../../../api/generated/model";
import { formatDate, formatNumber, formatRating, useLanguage } from "../../../lib/language";
import { displayName } from "../../../shared/displayName";
import { type Chapter, inOrder } from "./chapters";

interface EveningTextProps {
    recap: PersonalRecapDto;
    chapters: Chapter[];
}

/** A personal recap as text, every chapter below the other: for whoever reads rather than looks, and for screen readers. */
export function EveningText({ recap, chapters }: EveningTextProps) {
    const { t } = useTranslation();
    const language = useLanguage();
    const nameOf = ({ name }: { name: string | null }) => displayName(name, t);

    const paragraphs = (chapter: Chapter) => {
        switch (chapter.kind) {
            case "opening":
                return (
                    <>
                        <h1>{recap.session.active ? t("myRecap.titleSoFar") : t("myRecap.title")}</h1>
                        <p>{recap.session.name}, <time dateTime={recap.session.timestamp}>{formatDate(recap.session.timestamp, language, { dateStyle: "long" })}</time></p>
                    </>
                );
            case "first":
                return (
                    <>
                        <h2>{t("myRecap.first")}</h2>
                        <p><strong>{nameOf(chapter.pan)}</strong></p>
                        {chapter.pan.ingredients.length > 0 && <p>{inOrder(chapter.pan).map(nameOf).join(", ")}</p>}
                    </>
                );
            case "pans":
                return (
                    <>
                        <h2>{formatNumber(chapter.count, language)} {t("myRecap.pans", { count: chapter.count })}</h2>
                        {chapter.ingredients > 0 && <p>{t("myRecap.differentIngredients", { count: chapter.ingredients })}{chapter.noneTwice && ` ${t("myRecap.noneTwice")}`}</p>}
                    </>
                );
            case "top":
                return (
                    <>
                        <h2>{t("myRecap.top")}</h2>
                        <ol>
                            {chapter.ingredients.map(({ ingredient, pan_count }) => (
                                <li key={ingredient.id}>{nameOf(ingredient)} ({t("myRecap.times", { count: pan_count })})</li>
                            ))}
                        </ol>
                    </>
                );
            case "pair":
                return (
                    <>
                        <h2>{t("myRecap.pair")}</h2>
                        <p>{t("myRecap.pairNames", { first: nameOf(chapter.first), second: nameOf(chapter.second) })} {t("myRecap.pairTogether", { count: chapter.count })}</p>
                    </>
                );
            case "largest":
                return (
                    <>
                        <h2>{t("myRecap.largest")}</h2>
                        <p><strong>{nameOf(chapter.pan)}</strong>: {t("myRecap.atOnce", { count: chapter.pan.ingredients.length })}{chapter.isFirst && ` ${t("myRecap.largestWasFirst")}`}</p>
                        {!chapter.isFirst && <p>{inOrder(chapter.pan).map(nameOf).join(", ")}</p>}
                    </>
                );
            case "extras":
                return (
                    <>
                        <h2>{t("myRecap.extras")}</h2>
                        {chapter.cheese > 0 && <p>{t("myRecap.cheese", { count: chapter.cheese })}</p>}
                        {chapter.golden > 0 && <p>{t("myRecap.golden", { count: chapter.golden })}</p>}
                    </>
                );
            case "favorite":
                return (
                    <>
                        <h2>{t("myRecap.favorite")}</h2>
                        <p><strong>{nameOf(chapter.pan)}</strong></p>
                        <p>{t("myRecap.favoriteStars", { stars: formatRating(chapter.stars, language) })}</p>
                    </>
                );
            case "table":
                return (
                    <>
                        <h2>{chapter.place === null ? t("myRecap.table") : t("myRecap.place", { place: formatNumber(chapter.place, language), count: chapter.of })}</h2>
                        {chapter.xp > 0 && <p>{t("myRecap.xp", { xp: formatNumber(chapter.xp, language) })}</p>}
                        {chapter.ratings > 0 && <p>{t("recap.ratingsGivenCount", { count: chapter.ratings })}</p>}
                    </>
                );
            // The card of the figures that stand above already.
            case "closing":
                return null;
        }
    };

    return chapters.map((chapter) => <Fragment key={chapter.kind}>{paragraphs(chapter)}</Fragment>);
}
