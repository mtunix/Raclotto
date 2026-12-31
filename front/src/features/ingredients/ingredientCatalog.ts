import {
  createIngredient,
  deleteIngredient,
  getIngredient,
  importIngredients,
  refillIngredient,
  reimportIngredients,
  updateIngredient,
} from "../../api/generated/endpoints/ingredients/ingredients";
import {
  ApiErrorCode,
  type CreateIngredientBody,
  type ImportedIngredient,
  type IngredientDto,
  type IngredientImportDto,
  type IngredientReimportDto,
  type UpdateIngredientBody,
} from "../../api/generated/model";
import { report } from "../../lib/api/changes";
import { failedCode, failedStatus } from "../../lib/api/failedRequest";
import { type Allergen, ALLERGENS } from "../../model/diet";

export type CategoryProblem = "none" | "several";

/** The backend's rule: exactly one of meat, vegetarian, vegan and fish. */
export function categoryProblem(flags: { meat: boolean; vegetarian: boolean; vegan: boolean; fish: boolean }): CategoryProblem | null {
  const count = [flags.meat, flags.vegetarian, flags.vegan, flags.fish].filter(Boolean).length;
  if (count === 0) return "none";
  return count > 1 ? "several" : null;
}

async function thenRefetch<T>(sessionKey: string, change: Promise<T>): Promise<T> {
  const result = await change;
  void report({ type: "catalogChanged", sessionKey });
  return result;
}

export type Marked = Partial<Record<Allergen, boolean>>;

/**
 * What became of the allergens the user had marked when their check was refused: `added` without another tap,
 * `renamed` and so not added, since they may be about something else, `failed` to be added, or `none` was missing.
 */
export type MarkedOutcome = { kind: "added" | "failed" | "none" } | { kind: "renamed"; name: string };

/** Someone else changed the ingredient since it was read, so the check was refused. Reads like the failure it wraps. */
export class StaleCheck extends Error {
  readonly response: unknown;
  readonly marked: MarkedOutcome;

  constructor(refusal: Error, marked: MarkedOutcome) {
    super(refusal.message, { cause: refusal });
    this.response = "response" in refusal ? refusal.response : undefined;
    this.marked = marked;
  }
}

/** Adds the allergens in `marked` to the ingredient as it is now stored: a warning must not wait for a new check. */
async function addMarked(read: IngredientDto, marked: Marked): Promise<MarkedOutcome> {
  if (!ALLERGENS.some((allergen) => marked[allergen])) return { kind: "none" };
  try {
    const now = await getIngredient(read.id);
    if (now.name !== read.name || now.session_id !== read.session_id) return { kind: "renamed", name: now.name ?? "" };
    const missing: Marked = {};
    for (const allergen of ALLERGENS) if (marked[allergen] && !now[allergen]) missing[allergen] = true;
    if (Object.keys(missing).length === 0) return { kind: "none" };
    await updateIngredient(read.id, missing);
    return { kind: "added" };
  } catch {
    // The transport has logged it; whoever shows the refusal says that nothing was saved.
    return { kind: "failed" };
  }
}

// By session. Kept here, since an import goes on when the view that sent it is gone.
const importing = new Map<string, Promise<IngredientImportDto>>();

/** The import of the session this tab still waits for: until it settles, the kitchen may lack what it adds. */
export function importUnderway(sessionKey: string): Promise<IngredientImportDto> | undefined {
  return importing.get(sessionKey);
}

/** Every change to a session's ingredients, each reported as a catalog change. */
export const ingredientCatalog = {
  create(sessionKey: string, body: CreateIngredientBody): Promise<IngredientDto> {
    return thenRefetch(sessionKey, createIngredient(body, { session_key: sessionKey }));
  },

  /**
   * Changes the ingredient the user has `read`. When its check comes too late (`StaleCheck`), the allergens the user
   * `marked` are added all the same.
   */
  update(sessionKey: string, read: IngredientDto, body: UpdateIngredientBody, marked: Marked = body): Promise<IngredientDto> {
    return thenRefetch(
      sessionKey,
      updateIngredient(read.id, body).catch(async (error: unknown) => {
        const stale = error instanceof Error && failedCode(error) === ApiErrorCode.ingredient_changed;
        const refusal = stale ? new StaleCheck(error, await addMarked(read, marked)) : error;
        // Someone else's edit refused it, which this list doesn't show yet.
        if (failedStatus(error) === 409) void report({ type: "catalogChanged", sessionKey });
        throw refusal;
      }),
    );
  },

  /** Marks the ingredient unavailable; it stays in the session. */
  remove(sessionKey: string, ingredientId: number): Promise<void> {
    return thenRefetch(sessionKey, deleteIngredient(ingredientId, { session_key: sessionKey }));
  },

  refill(sessionKey: string, ingredientId: number): Promise<IngredientDto> {
    return thenRefetch(sessionKey, refillIngredient({ id: ingredientId }));
  },

  import(sessionKey: string, ingredients: ImportedIngredient[]): Promise<IngredientImportDto> {
    const sent = thenRefetch(sessionKey, importIngredients({ ingredients }, { session_key: sessionKey })).finally(() => {
      if (importing.get(sessionKey) === sent) importing.delete(sessionKey);
    });
    importing.set(sessionKey, sent);
    return sent;
  },

  reimport(sessionKey: string, ingredients: ImportedIngredient[]): Promise<IngredientReimportDto> {
    return thenRefetch(sessionKey, reimportIngredients({ ingredients }, { session_key: sessionKey }));
  },
};
