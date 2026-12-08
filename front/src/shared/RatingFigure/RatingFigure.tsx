import { StarFilled } from "@ant-design/icons";
import { formatRating } from "../../lib/language";
import "./RatingFigure.css";

/** An average rating as a figure: the number and a star. */
export function RatingFigure({ value, language }: { value: number; language: string | undefined }) {
  return (
    <span className="rating-figure">
      {formatRating(value, language)}
      <StarFilled className="rating-figure-star" aria-hidden />
    </span>
  );
}
