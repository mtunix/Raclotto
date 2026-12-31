/**
 * The diet hierarchy, as the backend enforces it when the current user is
 * updated (PATCH /auth/me): someone who eats meat also eats vegetarian and
 * vegan dishes, someone who eats vegetarian also eats vegan dishes, and
 * everybody eats at least vegetarian & vegan. Fish is independent.
 */
export type DietFlags = {
    meat: boolean;
    vegetarian: boolean;
    vegan: boolean;
};

export function normalizeDiet<T extends DietFlags>(prefs: T): T {
    if (prefs.meat) {
        return { ...prefs, vegetarian: true, vegan: true };
    }
    if (prefs.vegetarian) {
        return { ...prefs, vegan: true };
    }
    if (!prefs.vegan) {
        return { ...prefs, vegetarian: true, vegan: true };
    }
    return prefs;
}

/** Toggle one preference and re-apply the diet hierarchy. */
export function toggleDietPreference<T extends DietFlags>(
    prefs: T,
    name: string,
    checked: boolean,
): T {
    if (!(name in prefs)) return prefs;
    return normalizeDiet({ ...prefs, [name]: checked });
}

export const CATEGORIES = ["meat", "vegetarian", "vegan", "fish"] as const;
export type Category = (typeof CATEGORIES)[number];

/** Every allergen the app knows; "contains" on an ingredient, "tolerates" on a user. The backend's `SUBSTANCES`. */
export const ALLERGENS = ["histamine", "gluten", "fructose", "lactose", "nuts", "egg", "shellfish"] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const isCategory = (value: string | null): value is Category => CATEGORIES.some((category) => category === value);
export const isAllergen = (value: string): value is Allergen => ALLERGENS.some((allergen) => allergen === value);

/** The diet & intolerance flags a user picks ("all ok to snack"). */
export type DietPreferences = Record<Category | Allergen, boolean>;

export const DEFAULT_DIET_PREFERENCES: DietPreferences = {
    meat: false,
    vegetarian: true,
    vegan: true,
    fish: false,
    gluten: true,
    histamine: true,
    fructose: true,
    lactose: true,
    nuts: true,
    egg: true,
    shellfish: true,
};

/**
 * Whether somebody with this diet avoids an allergen; only they hear of checks (ADR 0034). What they may eat the backend
 * says.
 */
export const avoidsAllergen = (diet: Record<Allergen, boolean>): boolean => ALLERGENS.some((allergen) => !diet[allergen]);

/** The diet among a user's fields. */
export function dietOf(user: DietPreferences): DietPreferences {
    const diet = { ...DEFAULT_DIET_PREFERENCES };
    for (const flag of [...CATEGORIES, ...ALLERGENS]) diet[flag] = user[flag];
    return diet;
}
