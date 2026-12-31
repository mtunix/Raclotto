import { useAuthStore } from "../AuthSlice";
import { avoidsAllergen } from "../model/diet";

/** Whether the signed-in user avoids an allergen. Nobody else is asked for a check of ingredients or told of one. */
export const useAvoidsAllergen = (): boolean => useAuthStore(({ user }) => user !== null && avoidsAllergen(user));
