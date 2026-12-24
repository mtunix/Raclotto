import { ApiErrorCode, type RefusedIngredientsDto } from "../../api/generated/model";

/** The HTTP status a request failed with: from axios' response, or the `status` a test's fake sets. */
export function failedStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const response = "response" in error ? error.response : undefined;
  if (typeof response === "object" && response !== null && "status" in response && typeof response.status === "number") {
    return response.status;
  }
  return "status" in error && typeof error.status === "number" ? error.status : undefined;
}

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** The first error in the backend's `ErrorResponseDto`, when the failure carries one. */
function firstError(error: unknown): object | undefined {
  const response = isObject(error) && "response" in error ? error.response : undefined;
  const body = isObject(response) && "data" in response ? response.data : undefined;
  const errors = isObject(body) && "errors" in body ? body.errors : undefined;
  const first: unknown = Array.isArray(errors) ? errors[0] : undefined;
  return isObject(first) ? first : undefined;
}

/** The backend's code for a failed request, when it sent one. */
export function failedCode(error: unknown): unknown {
  const failed = firstError(error);
  return failed && "code" in failed ? failed.code : undefined;
}

type Translate = (key: string, options?: Record<string, string>) => string;

/** Which ingredients the error is about and why, one sentence per reason; empty when it names none. */
function refusedText(error: object, t: Translate): string {
  const refused = "refused" in error && isObject(error.refused) ? (error.refused as Partial<RefusedIngredientsDto>) : {};
  const { not_tolerated: notTolerated = [], unchecked = [] } = refused;
  return [
    notTolerated.length > 0 ? t("common.refusedNotTolerated", { names: notTolerated.join(", ") }) : "",
    unchecked.length > 0 ? t("common.refusedUnchecked", { names: unchecked.join(", ") }) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const KNOWN_CODES: ReadonlySet<unknown> = new Set(Object.values(ApiErrorCode));
const isKnownCode = (code: unknown): code is ApiErrorCode => KNOWN_CODES.has(code);

/**
 * What to tell the user about a failed request: the translation of the backend's error code, or of the
 * ingredients the error names, a generic
 * message for a code this client doesn't know, or `fallback` when the backend sent no error (no answer,
 * a proxy's page, a failure before the request).
 */
export function failureMessage(error: unknown, t: Translate, fallback: string): string {
  const failed = firstError(error);
  if (!failed || !("code" in failed)) return fallback;
  const { code } = failed;
  const refused = refusedText(failed, t);
  if (refused) return refused;
  return isKnownCode(code) ? t(`apiError.${code}`) : t("apiError.unknown");
}

/** Why a link could not be looked up, when that says nothing about the link: too many tries, or `fallback`. */
export function linkNotChecked(error: unknown, t: Translate, fallback: string): string {
  return failedStatus(error) === 429 ? t(`apiError.${ApiErrorCode.too_many_requests}`) : fallback;
}

/** Shortest password the backend accepts for a new account or a password change. */
export const MIN_PASSWORD_LENGTH = 8;
