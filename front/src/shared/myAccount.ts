import { useAuthStore } from "../AuthSlice";
import { changePassword, claimAccount, updateMe } from "../api/generated/endpoints/auth/auth";
import type { ChangePasswordBody, ClaimAccountBody, MeDto, UpdateMeBody } from "../api/generated/model";
import { report } from "../lib/api/changes";
import { type DietPreferences, normalizeDiet } from "../model/diet";

type DietKey = keyof DietPreferences;

/** The profile changes besides the diet, which goes whole as `diet`. */
export type AccountChanges = Omit<UpdateMeBody, DietKey> & { diet?: DietPreferences };

/** What others see of a user: their cards, profile and pans show it, so changing it refetches those. */
const SHOWN = ["name", "color", "profile_picture", "border_style", "border_texture", "border_effect"] as const;

/*
 * Every change the signed-in user makes to their own account. Each resolves once the auth store holds the
 * user as the backend saved them and what shows them elsewhere is refetched.
 */
export const myAccount = {
  /** Saves `changes`; the diet goes with its hierarchy applied, as the backend keeps it. */
  update({ diet, ...profile }: AccountChanges): Promise<MeDto> {
    return updateMe({ ...profile, ...(diet ? normalizeDiet(diet) : {}) }).then((me) => {
      useAuthStore.getState().setUser(me);
      if (SHOWN.some((field) => field in profile)) void report({ type: "profileChanged", userId: me.id });
      return me;
    });
  },

  /**
   * Signs in an account just created (registered, or joined as a guest) and saves the diet it chose, which
   * creating an account doesn't take. A diet that fails to save is only logged.
   */
  signInNew({ token, user }: { token: string; user: MeDto }, diet: DietPreferences): Promise<void> {
    useAuthStore.getState().login(token, user);
    return myAccount.update({ diet }).then(
      () => undefined,
      (error: unknown) => {
        console.error("Failed to save dietary preferences:", error);
      },
    );
  },

  /** A guest keeps their account by setting a password; generating pictures is theirs from then on. */
  claim(body: ClaimAccountBody): Promise<MeDto> {
    return claimAccount(body).then((me) => {
      useAuthStore.getState().setUser(me);
      void report({ type: "accountClaimed" });
      return me;
    });
  },

  /** Signs out every other device; this one goes on with the new token. */
  changePassword(body: ChangePasswordBody): Promise<void> {
    return changePassword(body).then(({ token }) => {
      useAuthStore.getState().setToken(token);
    });
  },
};
