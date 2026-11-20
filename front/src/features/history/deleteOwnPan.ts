import { deletePan } from "../../api/generated/endpoints/pans/pans";
import type { PanDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";

/** Delete the signed-in user's own pan, with its ratings, and report it; the lists showing it drop it. */
export async function deleteOwnPan(pan: PanDto): Promise<void> {
    await deletePan(pan.id);
    void report({ type: "panDeleted", pan });
}
