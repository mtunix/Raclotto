import { me, panPage } from "../lib/api/__fixtures__/backendResponses";
import { canChangeAdmin, canDeletePan, canInvite, canManageAdmins, canManageParty, canRemovePhoto } from "./permissions";

const other = { ...me, id: me.id + 100 };

describe("canManageParty", () => {
  const place = (may_manage: boolean) => ({ id: 1, key: "k", name: "n", active: true, may_manage });

  it("takes managing every session of the party", () => {
    expect(canManageParty({ id: 1, sessions: [place(true), place(true)] })).toBe(true);
    expect(canManageParty({ id: 1, sessions: [place(true), place(false)] })).toBe(false);
  });

  it("answers no without a party", () => {
    expect(canManageParty(null)).toBe(false);
  });
});

describe("canRemovePhoto", () => {
  it("takes a photo, and what the backend says of it", () => {
    expect(canRemovePhoto({ photo: "/api/pictures/new", may_remove_photo: true })).toBe(true);
    expect(canRemovePhoto({ photo: "/api/pictures/new", may_remove_photo: false })).toBe(false);
    expect(canRemovePhoto({ photo: null, may_remove_photo: true })).toBe(false);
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
