import { mutate } from "swr";
import { create } from "zustand";
import { getMe, updateMe } from "./api/generated/endpoints/auth/auth";
import type { MeDto } from "./api/generated/model";
import { useAppStore } from "./AppSlice";
import { setAuthHooks } from "./lib/api/transport";
import { type DietPreferences, normalizeDiet } from "./model/diet";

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
  /** Forget the user, their current session and every response cached for them, so the next user on the device sees none of it. */
  logout: () => void;
  fetchUser: () => Promise<void>;
}

// Load token from localStorage on init
const loadTokenFromStorage = (): string | null => {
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
    set({ token: null, user: null, userId: null, isAuthenticated: false, userLoadFailed: false });
    saveAuthToStorage(null, null);
    useAppStore.getState().clearSession();
    void mutate(() => true, undefined, { revalidate: false });
  },

  fetchUser: async () => {
    const { token, isLoadingUser } = get();
    if (!token || isLoadingUser) {
      return;
    }

    try {
      set({ isLoadingUser: true, userLoadFailed: false });
      const userData = await getMe();
      // Signed out, or in as someone else, while the request ran; a refreshed token is still them.
      const current = get();
      if (!current.token || (current.user && current.user.id !== userData.id)) {
        set({ isLoadingUser: false });
        return;
      }
      set({ user: userData, userId: userData.id, isLoadingUser: false });
      saveAuthToStorage(current.token, userData.id);
    } catch (error) {
      console.error("Failed to fetch user data:", error);
      // On auth error, logout is handled by the transport
      set({ isLoadingUser: false, userLoadFailed: true });
    }
  },
}));

/**
 * Sign in a user whose account was just created (registered, or joined as a guest) and save the
 * diet they chose, which creating an account doesn't take. A diet that fails to save is only logged.
 */
export function signInNewAccount({ token, user }: { token: string; user: MeDto }, diet: DietPreferences): Promise<void> {
  const { login, setUser } = useAuthStore.getState();
  login(token, user);
  return updateMe(normalizeDiet(diet))
    .then(setUser)
    .catch((error: unknown) => {
      console.error("Failed to save dietary preferences:", error);
    });
}

setAuthHooks({
  token: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().logout(),
});
