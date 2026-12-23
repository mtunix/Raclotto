import { useAuthStore } from "../AuthSlice";
import { changePassword, claimAccount, updateMe } from "../api/generated/endpoints/auth/auth";
import type { ChangePasswordBody, ClaimAccountBody, MeDto, UpdateMeBody } from "../api/generated/model";
import { report } from "../lib/api/changes";
import { ALLERGENS, CATEGORIES } from "../model/diet";

/** What others see of a user: their cards, profile and pans show it, so changing it refetches those. */
const SHOWN = ["name", "color", "profile_picture", "border_style", "border_texture", "border_effect"] as const;

const DIET = [...CATEGORIES, ...ALLERGENS];

/*
 * Every change the signed-in user makes to their own account. Each resolves once the auth store holds the
 * user as the backend saved them and what shows them elsewhere is refetched.
 */
export const myAccount = {
  update(changes: UpdateMeBody): Promise<MeDto> {
    return updateMe(changes).then((me) => {
      useAuthStore.getState().setUser(me);
      if (SHOWN.some((field) => field in changes)) void report({ type: "profileChanged", userId: me.id });
      if (DIET.some((flag) => flag in changes)) void report({ type: "dietChanged" });
      return me;
    });
  },

  /**
   * They know about the allergens the app has learned. Settled here at once, whether or not the request succeeds:
   * after a failure the notice comes back at a later start.
   */
  settleAllergenNotice(): void {
    const { user, setUser } = useAuthStore.getState();
    if (!user?.allergen_notice_due) return;
    setUser({ ...user, allergen_notice_due: false });
    // The answer stays out of the store: it could undo a change made since. The transport logs a failure.
    updateMe({ allergen_notice_due: false }).catch(() => undefined);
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
