import { create } from "zustand";
import { getMe } from "./api/generated/endpoints/auth/auth";
import type { MeDto } from "./api/generated/model";
import { forgetResponses } from "./lib/api/changes";
import { setAuthHooks } from "./lib/api/transport";
import { endWhatNobodyAsked, forgetAllUnanswered } from "./lib/api/unanswered";

/**
 * The signed-in user. `user` is the app's one copy of them: every response that returns the user
 * goes through `setUser`, and nothing else caches `/auth/me`.
 */
interface AuthState {
  token: string | null;
  user: MeDto | null;
  userId: number | null;
  isAuthenticated: boolean;
  isLoadingUser: boolean;
  /** `fetchUser` failed; the user stays unknown until it succeeds. */
  userLoadFailed: boolean;
  setToken: (token: string | null) => void;
  /** Take the user as a response returned them. */
  setUser: (user: MeDto) => void;
  /** Sign in with what login/register returned; only the token and user id are persisted. */
  login: (token: string, user: MeDto) => void;
  /** Forget the user, their current session, what they asked and every response cached for them, so the next user on the device sees none of it. */
  logout: () => void;
  /** The token no longer counts: as `logout`, but if the same user signs in again, they find what they asked. */
  expire: () => void;
  /** Load the user, and go on trying after a failure: until they are known or signed out, they are missing in every view. */
  fetchUser: () => Promise<void>;
}

// Load token from localStorage on init
export const loadTokenFromStorage = (): string | null => {
  try {
    const token = localStorage.getItem("auth_token");
    return token || null;
  } catch {
    return null;
  }
};

// Load userId from localStorage on init
const loadUserIdFromStorage = (): number | null => {
  try {
    const userIdStr = localStorage.getItem("auth_user_id");
    return userIdStr ? parseInt(userIdStr, 10) : null;
  } catch {
    return null;
  }
};

const saveAuthToStorage = (token: string | null, userId: number | null) => {
  if (token) {
    localStorage.setItem("auth_token", token);
  } else {
    localStorage.removeItem("auth_token");
  }
  if (userId !== null && userId !== undefined) {
    localStorage.setItem("auth_user_id", userId.toString());
  } else {
    localStorage.removeItem("auth_user_id");
  }
};

const FIRST_PAUSE_MS = 5_000;
const LONGEST_PAUSE_MS = 60_000;

const initialToken = loadTokenFromStorage();
const initialUserId = loadUserIdFromStorage();

export const useAuthStore = create<AuthState>((set, get) => ({
  token: initialToken,
  user: null,
  userId: initialUserId,
  isAuthenticated: !!initialToken,
  isLoadingUser: false,
  userLoadFailed: false,

  setToken: (token: string | null) => {
    set({ token, isAuthenticated: !!token });
    const state = get();
    saveAuthToStorage(token, state.userId);
  },

  setUser: (user: MeDto) => {
    set({ user, userLoadFailed: false });
  },

  login: (token: string, user: MeDto) => {
    set({ token, userId: user.id, isAuthenticated: true, user, userLoadFailed: false });
    saveAuthToStorage(token, user.id);
  },

  logout: () => {
    forgetAllUnanswered();
    saveAuthToStorage(null, null);
    get().expire();
  },

  expire: () => {
    // Another tab may have signed in since: its newer token stays for the next page.
    if (loadTokenFromStorage() === get().token) saveAuthToStorage(null, null);
    set({ token: null, user: null, userId: null, isAuthenticated: false, userLoadFailed: false });
    endWhatNobodyAsked();
    forgetResponses();
  },

  fetchUser: () => loadUser(FIRST_PAUSE_MS),
}));

let nextTry: ReturnType<typeof setTimeout> | undefined;

/** Loads the user; when that fails, again after `pause`, and then after pauses twice as long. */
async function loadUser(pause: number): Promise<void> {
  const { getState: get, setState: set } = useAuthStore;
  const { token, isLoadingUser } = get();
  if (!token || isLoadingUser) {
    return;
  }
  clearTimeout(nextTry);

  try {
    set({ isLoadingUser: true });
    const userData = await getMe();
    // Signed out, or in as someone else, while the request ran; a refreshed token is still them.
    const current = get();
    if (!current.token || (current.user && current.user.id !== userData.id)) {
      set({ isLoadingUser: false });
      return;
    }
    set({ user: userData, userId: userData.id, isLoadingUser: false, userLoadFailed: false });
    // Another tab may have signed out or in since, or renewed the token: what it stored stays for the next page.
    if (loadTokenFromStorage() === current.token) saveAuthToStorage(current.token, userData.id);
  } catch (error) {
    console.error("Failed to fetch user data:", error);
    set({ isLoadingUser: false });
    // Not once signed out, also by the transport on a 401. Nor for somebody known: a form would lose what they are editing.
    const stillWanted = () => get().token !== null && get().user === null;
    if (!stillWanted()) return;
    set({ userLoadFailed: true });
    nextTry = setTimeout(() => {
      if (stillWanted()) void loadUser(Math.min(pause * 2, LONGEST_PAUSE_MS));
    }, pause);
  }
}

setAuthHooks({
  token: () => useAuthStore.getState().token,
  userId: () => useAuthStore.getState().userId,
  onUnauthorized: () => useAuthStore.getState().expire(),
});
