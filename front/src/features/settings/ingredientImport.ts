import { IngredientType } from "../../api/generated/model";
import type { ImportedIngredient, IngredientTrait } from "../../api/generated/model";
import { type Allergen, ALLERGENS } from "../../model/diet";
import { allergensBy, isTrait, TRAITS } from "../../model/traits";

type Stated = Omit<ImportedIngredient, "id" | "session_id" | "type" | "allergens_checked" | "traits" | Allergen>;

/**
 * An ingredient of a pasted export file with every field filled in, editable before it is sent. An allergen the file
 * says nothing usable about has none: unknown, never "contains none". `unreadable` lists those it does mention.
 */
export interface StagedIngredient extends Required<Stated>, Partial<Record<Allergen, boolean>> {
  // Null for an ingredient the file lists without an id; a reimport creates it.
  id: number | null;
  // Whatever number the file says; validation reports one that is no ingredient type.
  type: number;
  unreadable: Allergen[];
  /** None when the file names none the app knows, not even an empty list: a reimport then leaves the stored ones. */
  traits?: IngredientTrait[];
  /** What the file lists as traits and the app doesn't know; not imported. */
  unknownTraits: string[];
}

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const bool = (value: unknown, fallback = false): boolean =>
  typeof value === "boolean" ? value : fallback;

// Files are written by hand and by chatbots. Only `false` itself says "contains none".
const YES = new Set(["true", "yes", "y", "ja", "j", "1"]);
const isYes = (value: unknown) =>
  value === true || value === 1 || (typeof value === "string" && YES.has(value.trim().toLowerCase()));

function readAllergens(raw: Raw): Pick<StagedIngredient, Allergen | "unreadable"> {
  const read: Pick<StagedIngredient, Allergen | "unreadable"> = { unreadable: [] };
  for (const allergen of ALLERGENS) {
    const value = raw[allergen];
    if (isYes(value)) read[allergen] = true;
    else if (value === false) read[allergen] = false;
    else if (value !== undefined && value !== null) read.unreadable.push(allergen);
  }
  return read;
}

function readTraits(raw: Raw): Pick<StagedIngredient, "traits" | "unknownTraits"> {
  const listed: unknown = typeof raw.traits === "string" ? [raw.traits] : raw.traits;
  if (!Array.isArray(listed)) return { unknownTraits: [] };
  const named = listed.map((trait: unknown) => (typeof trait === "string" ? trait.trim().toLowerCase() : JSON.stringify(trait)));
  const unknownTraits = named.filter((trait) => !isTrait(trait));
  const traits = TRAITS.filter((trait) => named.includes(trait));
  return traits.length === 0 && unknownTraits.length > 0 ? { unknownTraits } : { traits, unknownTraits };
}

/** The allergens a trait enters count as said by the file, whatever it says about them itself. */
function withAllergensBy(read: Pick<StagedIngredient, Allergen | "unreadable">, traits: IngredientTrait[]) {
  const entered = allergensBy(traits);
  return {
    ...read,
    ...Object.fromEntries(entered.map((allergen) => [allergen, true])),
    unreadable: read.unreadable.filter((allergen) => !entered.includes(allergen)),
  };
}

function stage(item: unknown): StagedIngredient {
  const raw = isRaw(item) ? item : {};
  const traits = readTraits(raw);
  return {
    id: typeof raw.id === "number" && raw.id > 0 ? raw.id : null,
    name: typeof raw.name === "string" ? raw.name : "",
    type:
      typeof raw.type === "number"
        ? raw.type
        : raw.type === "FILL"
          ? IngredientType.FILL
          : IngredientType.SAUCE,
    available: bool(raw.available, true),
    meat: bool(raw.meat),
    vegetarian: bool(raw.vegetarian),
    vegan: bool(raw.vegan),
    fish: bool(raw.fish),
    ...withAllergensBy(readAllergens(raw), traits.traits ?? []),
    spicy: typeof raw.spicy === "number" ? raw.spicy : 0,
    wildcard: bool(raw.wildcard),
    sweet: bool(raw.sweet),
    ...traits,
  };
}

/** The ingredients of an export file (`{ "ingredients": [...] }`), or null when the text is none. */
export function stageExportFile(text: string): StagedIngredient[] | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRaw(data) || !Array.isArray(data.ingredients)) return null;
  return data.ingredients.map(stage);
}

export function isIngredientType(type: number): type is IngredientType {
  return type === IngredientType.FILL || type === IngredientType.SAUCE;
}

/**
 * What an import sends for a staged ingredient: a reimport keeps the id that says which
 * ingredient to update, an import leaves it out. Null for a type that does not exist.
 */
export function toImported(staged: StagedIngredient, keepId: boolean): ImportedIngredient | null {
  const { id, type, unreadable: _, unknownTraits: __, ...fields } = staged;
  if (!isIngredientType(type)) return null;
  return keepId && id !== null ? { ...fields, type, id } : { ...fields, type };
}
