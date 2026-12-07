import { ApiErrorCode } from "../api/generated/model";
import { generationFailureMessage } from "./imageGeneration";

const t = (key: string) => key;

const answered = (status: number, code: ApiErrorCode) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { errors: [{ code, title: "English title", detail: "English detail" }] } },
  });

it("says why a generation was refused", () => {
  expect(generationFailureMessage(answered(403, ApiErrorCode.forbidden), t, "fallback")).toBe("image.generationForbidden");
});

it("says when the hour's generations are used up, not that sign-ins were", () => {
  expect(generationFailureMessage(answered(429, ApiErrorCode.too_many_requests), t, "fallback")).toBe(
    "image.tooManyGenerations",
  );
});

it("says what any other failure says", () => {
  expect(generationFailureMessage(answered(503, ApiErrorCode.image_generation_unavailable), t, "fallback")).toBe(
    "apiError.api_error_code.image_generation_unavailable",
  );
  expect(generationFailureMessage(new Error("Network Error"), t, "fallback")).toBe("fallback");
});
