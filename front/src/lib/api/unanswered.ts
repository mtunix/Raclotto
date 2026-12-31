import { signedInUser } from "./transport";

/*
 * What somebody asked the server for once and got no answer to yet, by the id they asked with (ADR 0021): asked for
 * again with the same id it isn't done twice. It is kept in `localStorage`, so it outlives a reload or a tab the phone
 * killed (ADR 0028), and only for the user who asked. Each question has an item of its own: tabs never write over one
 * another's.
 */
const PREFIX = "unanswered:";

interface Kept {
  id: string;
  /** When it was asked, by this device's clock, and for how long that is still meant by asking again. */
  since: number;
  forMs: number;
  about?: unknown;
}

export interface Unanswered {
  id: string;
  /** What `keepUnanswered` was given: from storage, so it may be anything. */
  about: unknown;
  /** Once it is answered or refused. */
  forget: () => void;
}

/** For when storage is missing or full: then what was asked lasts as long as the page. */
const here = new Map<string, Kept>();

/** What `ask` gets from storage, or `otherwise` where there is none. */
function fromStorage<T>(ask: (storage: Storage) => T, otherwise: T): T {
  try {
    return ask(window.localStorage);
  } catch {
    return otherwise;
  }
}

/** An id nobody guesses. Not `randomUUID`, which a page served without HTTPS doesn't have. */
function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function parsed(text: string | null): Kept | undefined {
  if (text === null) return undefined;
  try {
    const value = JSON.parse(text) as Partial<Kept> | null;
    if (typeof value?.id !== "string" || !/^[0-9a-f]{32}$/.test(value.id)) return undefined;
    if (typeof value.since !== "number" || typeof value.forMs !== "number") return undefined;
    return { id: value.id, since: value.since, forMs: value.forMs, about: value.about };
  } catch {
    return undefined;
  }
}

/** In either direction: a clock that was put right meanwhile must not keep it forever. */
const isMeant = (kept: Kept | undefined): kept is Kept => kept !== undefined && Math.abs(Date.now() - kept.since) < kept.forMs;

const keysIn = (storage: Storage) =>
  Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? "").filter((key) => key.startsWith(PREFIX));

const keyOf = (question: unknown) => PREFIX + JSON.stringify([signedInUser(), question]);

function handle(key: string, { id, about }: Kept): Unanswered {
  const forget = () => {
    if (here.get(key)?.id === id) here.delete(key);
    // Another tab may have asked anew since.
    fromStorage((storage) => {
      if (parsed(storage.getItem(key))?.id === id) storage.removeItem(key);
    }, undefined);
  };
  return { id, about, forget };
}

/** What the signed-in user asked with the same `question` and got no answer to, if they still mean it. */
export function findUnanswered(question: unknown): Unanswered | undefined {
  const key = keyOf(question);
  const kept = [fromStorage((storage) => parsed(storage.getItem(key)), undefined), here.get(key)].find(isMeant);
  return kept && handle(key, kept);
}

/** Keeps that the signed-in user asks `question`, with a new id, until it is forgotten or `forMs` are over. */
export function keepUnanswered(question: unknown, forMs: number, about?: unknown): Unanswered {
  const key = keyOf(question);
  const kept: Kept = { id: newId(), since: Date.now(), forMs, about };
  const stored = fromStorage((storage) => {
    storage.setItem(key, JSON.stringify(kept));
    return true;
  }, false);
  if (stored) here.delete(key);
  else here.set(key, kept);
  return handle(key, kept);
}

/** On sign-out: nobody else on this device is to find what the user asked. */
export function forgetAllUnanswered(): void {
  here.clear();
  fromStorage((storage) => keysIn(storage).forEach((key) => storage.removeItem(key)), undefined);
}

function forgetStale(): void {
  fromStorage(
    (storage) =>
      keysIn(storage)
        .filter((key) => !isMeant(parsed(storage.getItem(key))))
        .forEach((key) => storage.removeItem(key)),
    undefined,
  );
}

forgetStale();
