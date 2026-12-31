import { refreshToken } from "./api/generated/endpoints/auth/auth";
import { loadTokenFromStorage, useAuthStore } from "./AuthSlice";

const DAY_MS = 24 * 60 * 60 * 1000;

/** When the token was issued (its `iat`, in ms), read without verifying it; null if it can't be read. */
export function issuedAt(token: string): number | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  const base64 = payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "=");
  try {
    const claims: unknown = JSON.parse(atob(base64));
    if (typeof claims === "object" && claims !== null && "iat" in claims && typeof claims.iat === "number") {
      return claims.iat * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

export function needsRefresh(token: string, now: number): boolean {
  const issued = issuedAt(token);
  return issued === null || now - issued > DAY_MS;
}

/** Exchange the held token for a fresh one if it is more than a day old; a failed exchange keeps it. */
export function refreshIfStale(now: number = Date.now()): Promise<void> {
  const { token } = useAuthStore.getState();
  if (!token || !needsRefresh(token, now)) return Promise.resolve();
  return refreshToken()
    .then(({ token: fresh }) => {
      // Signed out, or in as someone else, while the request ran.
      if (useAuthStore.getState().token !== token) return;
      if (loadTokenFromStorage() === token) useAuthStore.getState().setToken(fresh);
      // Another tab signed out or in since: that stays for the next page, and this one goes on until it is closed.
      else useAuthStore.setState({ token: fresh });
    })
    .catch(() => {
      // The transport has logged it, and signed out on a 401; the next check tries again.
    });
}

/**
 * Keep an active user signed in: a token expires a week after it is issued, so check it on start-up and
 * then once a day while the app stays open, for whoever holds a token by then. Returns the stop.
 */
export function keepTokenFresh(): () => void {
  void refreshIfStale();
  const timer = setInterval(() => void refreshIfStale(), DAY_MS);
  return () => clearInterval(timer);
}
