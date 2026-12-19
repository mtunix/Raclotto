import { linkSessions, unlinkSession } from "../../api/generated/endpoints/sessions/sessions";
import type { MeDto, SessionDto, SessionSummaryDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";
import { canManageSession } from "../../model/permissions";

/**
 * The sessions `user` may link `session` with: the others they manage, outside its party; one already
 * in a different party can't join, the backend's `party_conflict`.
 */
export function linkableSessions(user: MeDto | null, session: SessionDto, sessions: readonly SessionDto[]): SessionDto[] {
  const party = session.party;
  const inParty = new Set((party?.sessions ?? []).map((member) => member.id));
  return sessions.filter(
    (other) =>
      other.id !== session.id &&
      !inParty.has(other.id) &&
      canManageSession(user, other) &&
      !(party && other.party && other.party.id !== party.id),
  );
}

const keysOf = (...parties: (readonly SessionSummaryDto[])[]) => [...new Set(parties.flat().map((member) => member.key))];

/** Linking sessions into a party and taking them out; each reports every session of the parties before and after. */
export const parties = {
  /** Links `other` into `session`'s party, `session` into `other`'s, or the two into a new one. */
  link(session: SessionDto, other: SessionDto): Promise<void> {
    return linkSessions(session.id, { session_id: other.id }).then((linked) =>
      report({
        type: "partyChanged",
        sessionKeys: keysOf([session], linked.party?.sessions ?? [], other.party?.sessions ?? []),
      }),
    );
  },

  /** Takes `member` out of `session`'s party, which dissolves once fewer than two sessions are left. */
  unlink(session: SessionDto, member: SessionSummaryDto): Promise<void> {
    return unlinkSession(member.id).then(() =>
      report({ type: "partyChanged", sessionKeys: keysOf([session], session.party?.sessions ?? []) }),
    );
  },
};
