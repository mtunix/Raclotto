import { putPanPhoto, removePanPhoto } from "../../api/generated/endpoints/pans/pans";
import type { PanDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";

/** Give the signed-in user's own pan `photo`, a JPEG as a data URL, in place of the one it has, and report it. */
export async function putPhoto(pan: PanDto, photo: string): Promise<void> {
    const fresh = await putPanPhoto(pan.id, { photo });
    void report({ type: "panPhotoChanged", pan: fresh });
}

/** Remove a pan's photo and report it; one that is gone already is no failure. */
export async function removePhoto(pan: PanDto): Promise<void> {
    const fresh = await removePanPhoto(pan.id);
    void report({ type: "panPhotoChanged", pan: fresh });
}
