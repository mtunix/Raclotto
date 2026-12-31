/** Finding something in the kitchen by a part of its name, whatever its case and accents: "kase" finds "Raclettekäse". */
import { sameName } from "../../model/names";

/** How many ingredients it takes before the kitchen offers a search: fewer fit on a phone. */
export const SEARCHABLE_FROM = 10;

const plain = (name: string | null) => (sameName(name) ?? "").normalize("NFD").replace(/\p{M}/gu, "");

/** Those of `items` whose name the search finds, in their order; all of them for an empty one. */
export function searched<T extends { name: string | null }>(items: T[], search: string): T[] {
  const wanted = plain(search);
  return wanted === "" ? items : items.filter((item) => plain(item.name).includes(wanted));
}
