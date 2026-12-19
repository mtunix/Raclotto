import { useGetImageGeneration } from "../api/generated/endpoints/images/images";
import { onErrorRetry } from "../lib/api/swrHooks";

/**
 * Whether the server can generate pictures (it can't without an image model). False until it has
 * said so, so nothing asks for a picture it can't make.
 */
export function useImageGeneration(): boolean {
  const { data } = useGetImageGeneration({
    swr: { onErrorRetry, revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false },
  });
  return data?.available === true;
}

/** A refused generation (a guest, or a level not reached yet) and the hourly limit say more than their codes. */
export function generationRefusals(t: (key: string) => string): Record<number, string> {
  return { 403: t("image.generationForbidden"), 429: t("image.tooManyGenerations") };
}
