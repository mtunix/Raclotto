import type { Middleware } from "swr";
import { openDisplay } from "../../api/generated/endpoints/displays/displays";
import type { PairingCodeDto } from "../../api/generated/model";
import { type AuthHooks, askWith } from "../../lib/api/transport";

/** Beside the signed-in user's `auth_token`, never in its place. */
const TOKEN_KEY = "display_token";

// For when storage is unavailable (private windows) or full.
let tokenHere: string | null = null;

/** The token this browser shows a session's dashboard with; null before its first code. */
export function displayToken(): string | null {
    try {
        return localStorage.getItem(TOKEN_KEY) ?? tokenHere;
    } catch {
        return tokenHere;
    }
}

function keepDisplayToken(token: string) {
    tokenHere = token;
    try {
        localStorage.setItem(TOKEN_KEY, token);
    } catch {
        // `tokenHere` does until the page is closed.
    }
}

/** A refused token signs nobody out; `useDisplay` sees the 401 and gets a new one. */
const DISPLAY: AuthHooks = { token: displayToken, userId: () => null, onUnauthorized: () => {} };

/** Has every request of the views below asked as the display, whoever is signed in. */
export const askAsDisplay: Middleware = (useNext) => (key, fetcher, config) =>
    useNext(key, fetcher && ((...args: unknown[]) => askWith(DISPLAY, () => fetcher(...args))), config);

let opening: Promise<PairingCodeDto> | null = null;

/** A new code for this screen, which gives up what it was before; whoever asks meanwhile gets the same one. */
export function openAnew(): Promise<PairingCodeDto> {
    opening ??= askWith(DISPLAY, () => openDisplay({ replaces: displayToken() }))
        .then(({ token, waiting }) => {
            keepDisplayToken(token);
            return waiting;
        })
        .finally(() => {
            opening = null;
        });
    return opening;
}
