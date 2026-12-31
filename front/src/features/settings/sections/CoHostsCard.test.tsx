import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { mutate } from "swr";
import { useAuthStore } from "../../../AuthSlice";
import type { SessionDto, SessionMemberDto } from "../../../api/generated/model";
import { me, session, sessionMembers } from "../../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../../lib/api/changes";
import { FakeTransport } from "../../../lib/api/fakeTransport";
import { setTransport } from "../../../lib/api/transport";
import { renderRoute } from "../../../testUtils";
import { CoHostsCard } from "./CoHostsCard";

const [ada, ben, eve, finn] = sessionMembers;
const coHosted: SessionDto = { ...session, may_manage: true, may_delete: false };
const pathOf = ({ user }: SessionMemberDto) => `/sessions/${session.id}/co-hosts/${user.id}`;

let fake: FakeTransport;
let members: SessionMemberDto[];
let reported: Change[];

beforeEach(async () => {
    await mutate(() => true, undefined, { revalidate: false });
    members = sessionMembers;
    fake = new FakeTransport().on("GET", `/sessions/${session.id}/members`, () => members);
    setTransport(fake);
    reported = [];
    onTestFinished(onChange((change) => reported.push(change)));
    useAuthStore.setState({ user: { ...me, id: ada.user.id } });
});

const row = ({ user }: SessionMemberDto) => within(screen.getByText(user.name).closest("li")!);

async function renderCard(shown = session) {
    renderRoute(<CoHostsCard session={shown} />, { sharedCache: true });
    await screen.findByText(eve.user.name);
}

const changed = { type: "coHostsChanged", sessionId: session.id, sessionKey: session.key };

it("offers a switch for every member with a phone but the creator", async () => {
    await renderCard();

    expect(screen.getAllByRole("switch").map((each) => (each as HTMLInputElement).ariaChecked)).toEqual(["true", "false"]);
    expect(row(ada).getByText("coHosts.creator")).toBeInTheDocument();
    expect(row(ben).getByText("coHosts.coHost")).toBeInTheDocument();
    expect(row(eve).queryByText(/^coHosts/)).not.toBeInTheDocument();
    expect(row(finn).getByText("coHosts.seated")).toBeInTheDocument();
    for (const member of [ada, finn]) expect(row(member).queryByRole("switch")).not.toBeInTheDocument();
});

it("lets a member manage the session too, and no longer", async () => {
    fake.on("PUT", pathOf(eve), undefined).on("DELETE", pathOf(ben), undefined);
    await renderCard();

    fireEvent.click(row(eve).getByRole("switch"));
    expect(await screen.findByText(/^coHosts\.appointed/)).toBeInTheDocument();
    expect(fake.last("PUT", pathOf(eve))).toBeDefined();
    fireEvent.click(row(ben).getByRole("switch"));
    expect(await screen.findByText(/^coHosts\.dismissed/)).toBeInTheDocument();

    expect(fake.last("DELETE", pathOf(ben))).toBeDefined();
    expect(reported).toEqual([changed, changed]);
});

it("says why it was refused, and leaves the switch as it was", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("PUT", pathOf(eve), () => {
        throw Object.assign(new Error("403"), { response: { status: 403, data: { errors: [{ code: "api_error_code.forbidden" }] } } });
    });
    await renderCard();

    fireEvent.click(row(eve).getByRole("switch"));

    expect(await screen.findByText("apiError.api_error_code.forbidden")).toBeInTheDocument();
    expect(row(eve).getByRole("switch")).not.toBeChecked();
    expect(reported).toEqual([]);
});

it("shows a co-host who manages the session and lets them only step down, once they confirm", async () => {
    useAuthStore.setState({ user: { ...me, id: ben.user.id } });
    fake.on("DELETE", pathOf(ben), undefined);
    await renderCard(coHosted);
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "coHosts.stepDown" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "common.cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(fake.last("DELETE", pathOf(ben))).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "coHosts.stepDown" }));
    await act(async () => {
        fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "coHosts.stop" }));
    });

    expect(await screen.findByText("coHosts.steppedDown")).toBeInTheDocument();
    expect(fake.last("DELETE", pathOf(ben))).toBeDefined();
    expect(reported).toEqual([changed]);
});
