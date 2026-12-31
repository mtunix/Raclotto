import { failedCode } from "./failedRequest";
import { findUnanswered, keepUnanswered } from "./unanswered";

// By then, whoever asks the same probably saw what became of it and wants another.
const MEANT_FOR_MS = 10 * 60_000;

/**
 * Sends a request the backend carries out once per id. Until an answer comes, the same user asking the same `question`
 * again uses the same id, also after a reload: a pan rolled although its answer got lost is shown instead of rolled twice.
 */
export function askOnce<T>(question: unknown, send: (id: string) => Promise<T>): Promise<T> {
  const asked = findUnanswered(question) ?? keepUnanswered(question, MEANT_FOR_MS);
  asked.hold();
  return send(asked.id).then(
    (answer) => {
      asked.forget();
      return answer;
    },
    (error: unknown) => {
      // Refused, so nothing came of it.
      if (failedCode(error) !== undefined) asked.forget();
      throw error;
    },
  );
}
