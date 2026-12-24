import { failedCode } from "./failedRequest";

// By then, whoever asks the same probably saw what became of it and wants another.
const MEANT_FOR_MS = 10 * 60_000;

const unanswered = new Map<string, { id: string; since: number }>();

/** An id nobody guesses. Not `randomUUID`, which a page served without HTTPS doesn't have. */
export function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Sends a request the backend carries out once per id. Until an answer comes, asking the same `question` again uses
 * the same id, so a pan rolled although its answer got lost is shown instead of rolled twice.
 */
export function askOnce<T>(question: unknown, send: (id: string) => Promise<T>): Promise<T> {
  const key = JSON.stringify(question);
  const kept = unanswered.get(key);
  const asked = kept && Date.now() - kept.since < MEANT_FOR_MS ? kept : { id: newId(), since: Date.now() };
  unanswered.set(key, asked);
  return send(asked.id).then(
    (answer) => {
      unanswered.delete(key);
      return answer;
    },
    (error: unknown) => {
      // Refused, so nothing came of it.
      if (failedCode(error) !== undefined) unanswered.delete(key);
      throw error;
    },
  );
}
