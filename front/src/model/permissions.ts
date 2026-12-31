import type { MeDto, PanDto, PartyDto } from "../api/generated/model";

/** Configure a party's shared events: whoever may manage every session in it, each of which says so itself (`may_manage`). */
export function canManageParty(party: PartyDto | null): boolean {
  return party !== null && party.sessions.every((session) => session.may_manage);
}

/** Delete a pan, with its ratings: its author alone, not even an admin. */
export function canDeletePan(user: MeDto | null, pan: Pick<PanDto, "user_id">): boolean {
  return user !== null && pan.user_id === user.id;
}

/** Add or replace a pan's photo: its author alone, while the session is open. */
export function canPhotographPan(user: MeDto | null, pan: Pick<PanDto, "user_id" | "session_active">): boolean {
  return user !== null && pan.user_id === user.id && pan.session_active;
}

/** Remove a pan's photo, if it has one: its author or whoever manages its session, in a closed session too. */
export function canRemovePhoto(pan: Pick<PanDto, "may_remove_photo" | "photo">): boolean {
  return pan.photo !== null && pan.may_remove_photo;
}

/** See who is an admin: admins only. */
/** Guests invite no one until they keep their account. */
export function canInvite(user: MeDto | null): boolean {
  return user !== null && !user.is_guest;
}

/** Generate pictures: guests can't until they keep their account. */
export function canGeneratePicture(user: MeDto | null): boolean {
  return user !== null && !user.is_guest;
}

export function canManageAdmins(user: MeDto | null): boolean {
  return user?.is_admin ?? false;
}

/** Grant or revoke admin: an admin, for anyone but themselves, so the last admin can't be lost. */
export function canChangeAdmin(user: MeDto | null, other: { id: number }): boolean {
  return canManageAdmins(user) && user?.id !== other.id;
}
