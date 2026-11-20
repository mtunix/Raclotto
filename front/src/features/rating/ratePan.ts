import { useAuthStore } from "../../AuthSlice";
import { getPan } from "../../api/generated/endpoints/pans/pans";
import { createRating } from "../../api/generated/endpoints/ratings/ratings";
import type { PanDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";

/**
 * Rate a pan as the signed-in user, or change the stars they gave it, and report the rating with
 * the pan's new average. Resolves to that pan.
 */
export async function ratePan(panId: number, stars: number): Promise<PanDto> {
  await createRating({ pan_id: panId, rating: stars });
  const pan = await getPan(panId);
  void report({ type: "panRated", pan, raterId: useAuthStore.getState().user?.id ?? null });
  return pan;
}
