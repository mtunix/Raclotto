import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { PlaceDto } from "../../../api/generated/model";
import { formatNumber, useLanguage } from "../../../lib/language";
import { RatingFigure } from "../../../shared/RatingFigure/RatingFigure";
import { displayName } from "../../../shared/displayName";
import { DashboardCard, PlaceTag } from "./DashboardCard";

type Figure = (place: PlaceDto) => number | null;

/** The ids of the places with the highest `figure`, every one of them on a tie; none while nobody has any. */
function leaders(places: PlaceDto[], figure: Figure): Set<number> {
    const values = places.map(figure).filter((value): value is number => value !== null);
    const best = Math.max(0, ...values);
    return new Set(best > 0 ? places.filter((place) => figure(place) === best).map((place) => place.session.id) : []);
}

/** The party's places against each other tonight, one column each, the leader of each figure highlighted. */
export function HeadToHeadCard({ places }: { places: PlaceDto[] }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const figures: { key: string; label: string; value: Figure; show: (value: number | null) => ReactNode }[] = [
        { key: "pans", label: t("dashboard.pansTonight"), value: (place) => place.pan_count, show: (n) => formatNumber(n ?? 0, language) },
        { key: "people", label: t("dashboard.atTheTable"), value: (place) => place.people, show: (n) => formatNumber(n ?? 0, language) },
        {
            key: "stars",
            label: t("dashboard.averageStars"),
            value: (place) => place.average_rating,
            show: (n) => (n === null ? "–" : <RatingFigure value={n} language={language} />),
        },
        { key: "xp", label: "XP", value: (place) => place.xp, show: (n) => formatNumber(n ?? 0, language) },
    ];
    const row = (key: string, label: string, cells: ReactNode[]) => (
        <tr key={key}>
            <th scope="row" className="dashboard-h2h-label">
                {label}
            </th>
            {cells}
        </tr>
    );

    return (
        <DashboardCard title={t("dashboard.headToHead")} className="dashboard-h2h">
            <div className="dashboard-h2h-scroll">
                <table className="dashboard-h2h-table">
                    <thead>
                        <tr>
                            <td />
                            {places.map((place) => (
                                <th key={place.session.id} scope="col">
                                    <PlaceTag place={place.session} />
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {figures.map((figure) => {
                            const leading = leaders(places, figure.value);
                            return row(
                                figure.key,
                                figure.label,
                                places.map((place) => (
                                    <td
                                        key={place.session.id}
                                        className={leading.has(place.session.id) ? "dashboard-h2h-lead" : undefined}
                                    >
                                        {figure.show(figure.value(place))}
                                    </td>
                                )),
                            );
                        })}
                        {row(
                            "hour",
                            t("ingredientOfTheHour.title"),
                            places.map((place) => (
                                <td key={place.session.id} className="dashboard-h2h-hour">
                                    {place.ingredient_of_the_hour ? displayName(place.ingredient_of_the_hour.name, t) : "–"}
                                </td>
                            )),
                        )}
                    </tbody>
                </table>
            </div>
        </DashboardCard>
    );
}
