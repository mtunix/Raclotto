import { me, panPage, session } from "../lib/api/__fixtures__/backendResponses";
import { canChangeAdmin, canDeletePan, canInvite, canManageAdmins, canManageParty, canManageSession } from "./permissions";

const other = { ...me, id: me.id + 100 };

describe("canManageSession", () => {
  it("lets the creator and admins manage a session", () => {
    const own = { ...session, created_by_user_id: me.id };

    expect(canManageSession(me, own)).toBe(true);
    expect(canManageSession(other, own)).toBe(false);
    expect(canManageSession({ ...other, is_admin: true }, own)).toBe(true);
  });

  it("leaves a session without a creator to admins", () => {
    const orphan = { ...session, created_by_user_id: null };

    expect(canManageSession(me, orphan)).toBe(false);
    expect(canManageSession({ ...me, is_admin: true }, orphan)).toBe(true);
  });

  it("answers no while the user or the session is unknown", () => {
    expect(canManageSession(null, session)).toBe(false);
    expect(canManageSession(me, null)).toBe(false);
  });
});

describe("canManageParty", () => {
  const place = (created_by_user_id: number | null) => ({ id: 1, key: "k", name: "n", active: true, created_by_user_id });

  it("takes managing every session of the party", () => {
    expect(canManageParty(me, { id: 1, sessions: [place(me.id), place(me.id)] })).toBe(true);
    expect(canManageParty(me, { id: 1, sessions: [place(me.id), place(other.id)] })).toBe(false);
    expect(canManageParty({ ...other, is_admin: true }, { id: 1, sessions: [place(me.id), place(null)] })).toBe(true);
  });

  it("answers no without a party", () => {
    expect(canManageParty(me, null)).toBe(false);
  });
});

describe("canDeletePan", () => {
  const own = { ...panPage.items[0], user_id: me.id };

  it("lets only the author delete a pan, not even an admin", () => {
    expect(canDeletePan(me, own)).toBe(true);
    expect(canDeletePan(other, own)).toBe(false);
    expect(canDeletePan({ ...other, is_admin: true }, own)).toBe(false);
  });

  it("answers no while the user is unknown", () => {
    expect(canDeletePan(null, own)).toBe(false);
  });
});

describe("admin rights", () => {
  const admin = { ...me, is_admin: true };

  it("are for admins to see and change", () => {
    expect(canManageAdmins(admin)).toBe(true);
    expect(canChangeAdmin(admin, other)).toBe(true);
    expect(canManageAdmins(me)).toBe(false);
    expect(canChangeAdmin(me, other)).toBe(false);
    expect(canManageAdmins(null)).toBe(false);
  });

  it("are never an admin's own to change", () => {
    expect(canChangeAdmin(admin, me)).toBe(false);
  });
});

describe("canInvite", () => {
  it("lets anyone signed in invite but a guest", () => {
    expect(canInvite(me)).toBe(true);
    expect(canInvite({ ...me, is_guest: true })).toBe(false);
    expect(canInvite(null)).toBe(false);
  });
});
