import type { MeDto, PanDto, PartyDto, SessionDto } from "../api/generated/model";

/**
 * Rename, close, reactivate, delete, configure events, take out of its party, roll a round, seat a guest, start a bingo game, print
 * its cards and pair a screen: the session's creator or an admin, as the backend decides (interactor/permissions.py); views only hide what it would refuse.
 * Linking two sessions into a party takes managing both.
 */
export function canManageSession(user: MeDto | null, session: Pick<SessionDto, "created_by_user_id"> | null): boolean {
  if (!user || !session) return false;
  return user.is_admin || session.created_by_user_id === user.id;
}

/** Configure a party's shared events: whoever may manage every session in it. */
export function canManageParty(user: MeDto | null, party: PartyDto | null): boolean {
  return party !== null && party.sessions.every((session) => canManageSession(user, session));
}

/** Delete a pan, with its ratings: its author alone, not even an admin. */
export function canDeletePan(user: MeDto | null, pan: Pick<PanDto, "user_id">): boolean {
  return user !== null && pan.user_id === user.id;
}

/** Add or replace a pan's photo: its author alone, while the session is open. */
export function canPhotographPan(user: MeDto | null, pan: Pick<PanDto, "user_id" | "session_active">): boolean {
  return user !== null && pan.user_id === user.id && pan.session_active;
}

/** Remove a pan's photo: its author, the session's creator or an admin, in a closed session too. */
export function canRemovePhoto(user: MeDto | null, pan: Pick<PanDto, "user_id" | "session_creator_id" | "photo">): boolean {
  if (!user || pan.photo === null) return false;
  return user.is_admin || pan.user_id === user.id || pan.session_creator_id === user.id;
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
