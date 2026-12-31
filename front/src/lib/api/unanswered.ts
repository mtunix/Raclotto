import { signedInUser } from "./transport";

/*
 * What somebody asked the server for once and got no answer to yet, by the id they asked with (ADR 0021): asked for
 * again with the same id it isn't done twice. It is kept twice (ADR 0028), and only for the user who asked: in
 * `localStorage`, for a tab opened after the phone killed the one that asked, and in the `sessionStorage` of the tab
 * that asked. That one outlives a reload, and no other tab can answer, forget or overwrite it.
 */
const PREFIX = "unanswered:";
/** When somebody last signed out on this device, or was by a 401. */
const SIGNED_OUT_KEY = "signed_out_at";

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
  /** Before asking for it again: from then on this tab holds on to it too, whichever tab asked first. */
  hold: () => void;
  /** Once it is answered or refused, or the user was told what became of it: this tab and those opened later forget it. */
  forget: () => void;
}

const ofThisTab = () => window.sessionStorage;
const ofTheDevice = () => window.localStorage;

/** For when the tab's storage is missing or full: then what was asked lasts as long as the page. */
const here = new Map<string, Kept>();

/** What `ask` gets from a storage, or `otherwise` where there is none. */
function from<T>(open: () => Storage, ask: (storage: Storage) => T, otherwise: T): T {
  try {
    return ask(open());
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

/**
 * What was asked before signing in belongs to no user, and a join's id opens the guest's account: after a sign-out, in
 * whichever tab, somebody else may be asking.
 */
function isFromBeforeSignOut({ since }: Kept): boolean {
  if (signedInUser() !== null) return false;
  const signedOut = from(ofTheDevice, (storage) => Number(storage.getItem(SIGNED_OUT_KEY)), 0);
  // One in the future is from before the clock was put back.
  return since <= signedOut && signedOut <= Date.now();
}

const keysIn = (storage: Storage) =>
  Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? "").filter((key) => key.startsWith(PREFIX));

const keyOf = (question: unknown) => PREFIX + JSON.stringify([signedInUser(), question]);

const read = (open: () => Storage, key: string) => from(open, (storage) => parsed(storage.getItem(key)), undefined);

function write(open: () => Storage, key: string, kept: Kept): boolean {
  return from(open, (storage) => {
    storage.setItem(key, JSON.stringify(kept));
    return true;
  }, false);
}

function holdHere(key: string, kept: Kept): void {
  if (write(ofThisTab, key, kept)) here.delete(key);
  else here.set(key, kept);
}

function handle(key: string, kept: Kept): Unanswered {
  const forget = () => {
    if (here.get(key)?.id === kept.id) here.delete(key);
    // Something else may have been asked since, by another tab too.
    for (const open of [ofThisTab, ofTheDevice]) {
      if (read(open, key)?.id === kept.id) from(open, (storage) => storage.removeItem(key), undefined);
    }
  };
  return { id: kept.id, about: kept.about, hold: () => holdHere(key, kept), forget };
}

/** What the signed-in user asked with the same `question` and got no answer to, if they still mean it: in this tab first. */
export function findUnanswered(question: unknown): Unanswered | undefined {
  const key = keyOf(question);
  const kept = [read(ofThisTab, key), here.get(key), read(ofTheDevice, key)].find(
    (one): one is Kept => isMeant(one) && !isFromBeforeSignOut(one),
  );
  return kept && handle(key, kept);
}

/** Keeps that the signed-in user asks `question`, with a new id, until it is forgotten or `forMs` are over. */
export function keepUnanswered(question: unknown, forMs: number, about?: unknown): Unanswered {
  const key = keyOf(question);
  const kept: Kept = { id: newId(), since: Date.now(), forMs, about };
  holdHere(key, kept);
  write(ofTheDevice, key, kept);
  return handle(key, kept);
}

function clear(isOver: (kept: Kept | undefined) => boolean): void {
  for (const open of [ofThisTab, ofTheDevice]) {
    from(
      open,
      (storage) =>
        keysIn(storage)
          .filter((key) => isOver(parsed(storage.getItem(key))))
          .forEach((key) => storage.removeItem(key)),
      undefined,
    );
  }
}

/** On sign-out: whoever uses this tab or the device next is not to find what the user asked. */
export function forgetAllUnanswered(): void {
  here.clear();
  clear(() => true);
}

/** Also when a token no longer counts: what was asked before signing in is over, in every tab (`isFromBeforeSignOut`). */
export function endWhatNobodyAsked(): void {
  from(ofTheDevice, (storage) => storage.setItem(SIGNED_OUT_KEY, String(Date.now())), undefined);
}

clear((kept) => !isMeant(kept));
