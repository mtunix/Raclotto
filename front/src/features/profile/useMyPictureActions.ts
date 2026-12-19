import { useTranslation } from "react-i18next";
import { useAuthStore } from "../../AuthSlice";
import { useChange } from "../../lib/api/useChange";
import { generationRefusals } from "../../shared/imageGeneration";
import { changeMyPicture, generateMyPicture } from "../../shared/myProfilePicture";

/** Changing or regenerating the picture on the signed-in user's own profile; does nothing on anyone else's. */
export function useMyPictureActions(isOwnProfile: boolean, levelId: number | undefined) {
  const { t } = useTranslation();
  const signedIn = useAuthStore((state) => state.user !== null);
  const changing = useChange();
  const generating = useChange();
  const allowed = isOwnProfile && signedIn;

  function change(picture: string | null): Promise<void> {
    if (!allowed) return Promise.resolve();
    return changing
      .run(() => changeMyPicture(picture), { failed: t("profile.pictureUpdateFailed"), succeeded: t("profile.pictureUpdated") })
      .then(() => undefined);
  }

  function regenerate() {
    if (!allowed) return;
    void generating.run(
      () =>
        generateMyPicture(levelId).then(({ image_base64 }) => {
          if (!image_base64) throw new Error("The generated picture is empty");
        }),
      { failed: t("profile.regenerateFailed"), succeeded: t("profile.pictureUpdated"), byStatus: generationRefusals(t) },
    );
  }

  return { changing: changing.pending, generating: generating.pending, change, regenerate };
}
