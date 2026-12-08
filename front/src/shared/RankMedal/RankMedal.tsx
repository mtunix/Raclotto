import { formatNumber } from "../../lib/language";
import "./RankMedal.css";

/** A place in a ranking: a gold, silver or bronze medal for the first three, the number after. */
export function RankMedal({ rank, language }: { rank: number; language: string | undefined }) {
  const medal = rank <= 3 ? ` rank-medal-${rank}` : "";
  return <span className={`rank-medal${medal}`}>{formatNumber(rank, language)}</span>;
}
