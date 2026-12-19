import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useGetProfilePictureHistory } from "../../api/generated/endpoints/images/images";
import { useChange } from "../../lib/api/useChange";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { chooseCandidatePicture } from "../myProfilePicture";

/** A user's pictures, loaded while `active`, and choosing the one their generated pictures start from. */
export function usePictureHistory(userId: number | undefined, active: boolean) {
  const { t } = useTranslation();
  const { data: history = [], isLoading: loading } = useGetProfilePictureHistory(userId ?? 0, {
    swr: { enabled: active && !!userId, onErrorRetry, revalidateOnFocus: false },
  });
  // The picture being made the candidate, while the request runs.
  const [choosing, setChoosing] = useState<number | null>(null);
  const { run } = useChange();

  function choose(pictureId: number) {
    if (!userId) return;
    setChoosing(pictureId);
    void run(() => chooseCandidatePicture(userId, pictureId), {
      failed: t("image.candidatePictureSetFailed"),
      succeeded: t("image.candidatePictureSet"),
    }).then(() => setChoosing(null));
  }

  return { history, loading, choosing, choose };
}
