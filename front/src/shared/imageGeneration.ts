import { useGetImageGeneration } from "../api/generated/endpoints/images/images";
import { failedStatus, failureMessage } from "../lib/api/failedRequest";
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

/**
 * What to tell the user about a failed generation: a refusal (a guest, or a level not reached yet)
 * and the hourly limit have texts of their own; anything else is what `failureMessage` says.
 */
export function generationFailureMessage(error: unknown, t: (key: string) => string, fallback: string): string {
  switch (failedStatus(error)) {
    case 403:
      return t("image.generationForbidden");
    case 429:
      return t("image.tooManyGenerations");
    default:
      return failureMessage(error, t, fallback);
  }
}
