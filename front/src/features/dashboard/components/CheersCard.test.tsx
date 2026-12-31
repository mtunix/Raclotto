import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { SessionDto, SessionSummaryDto } from "../../../api/generated/model";
import { session } from "../../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../../lib/api/changes";
import { FakeTransport } from "../../../lib/api/fakeTransport";
import { setTransport } from "../../../lib/api/transport";
import { renderInSession } from "../../../testUtils";
import { CheersCard } from "./CheersCard";

const place = (id: number, name: string, active = true): SessionSummaryDto => ({ id, key: name, name, active, may_manage: false });
const kitchen = place(session.id, "Kitchen");
const [garden, attic, cellar] = [place(11, "Garden"), place(12, "Attic"), place(13, "Cellar", false)];
const at = (...sessions: SessionSummaryDto[]): SessionDto => ({ ...session, may_cheer: true, party: { id: 1, sessions } });
const PATH = `/sessions/${session.id}/cheers`;

let fake: FakeTransport;
let reported: Change[];

beforeEach(() => {
    fake = new FakeTransport().on("POST", PATH, undefined);
    setTransport(fake);
    reported = [];
    onTestFinished(onChange((change) => reported.push(change)));
});

const button = (greeting: string) => screen.getByRole("button", { name: `events.cheer.greetings.${greeting}` });
const refusal = (status: number, code: string) => () => {
    throw Object.assign(new Error(code), { response: { status, data: { errors: [{ code: `api_error_code.${code}` }] } } });
};

it("sends the greeting to the only other table with one tap, and says so in place", async () => {
    renderInSession(at(kitchen, garden, cellar), <CheersCard />);
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(4);

    fireEvent.click(button("more_cheese"));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("cheers.sent"));
    expect(fake.last("POST", PATH)?.body).toEqual({ to_session_id: garden.id, greeting: "more_cheese" });
    expect(reported).toEqual([{ type: "cheerSent" }]);
});

it("lets one choose among the other open tables", async () => {
    renderInSession(at(kitchen, garden, attic, cellar), <CheersCard />);
    expect(screen.getAllByRole("radio").map((radio) => radio.closest("label")?.textContent)).toEqual(["Garden", "Attic"]);
    expect(screen.getByRole("radio", { name: "Garden" })).toBeChecked();

    fireEvent.click(screen.getByRole("radio", { name: "Attic" }));
    await act(() => {
        fireEvent.click(button("cheers"));
        return Promise.resolve();
    });

    expect(fake.last("POST", PATH)?.body).toEqual({ to_session_id: attic.id, greeting: "cheers" });
});

it.each([
    ["a greeting that came too soon", 429, "too_many_requests", "cheers.tooSoon"],
    ["a table that left the party", 409, "not_in_party", "apiError.api_error_code.not_in_party"],
])("says in place why %s wasn't sent", async (_, status, code, text) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("POST", PATH, refusal(status, code));
    renderInSession(at(kitchen, garden), <CheersCard />);

    fireEvent.click(button("cheers"));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(text));
    expect(reported).toEqual([]);
});

it("sends one at a time", async () => {
    let answer = () => {};
    fake.on("POST", PATH, () => new Promise<void>((resolve) => (answer = resolve)));
    renderInSession(at(kitchen, garden), <CheersCard />);

    fireEvent.click(button("cheers"));
    fireEvent.click(button("more_cheese"));
    await act(() => Promise.resolve(answer()));

    expect(fake.requests).toHaveLength(1);
});

it.each<[string, SessionDto]>([
    ["whoever is no member", { ...at(kitchen, garden), may_cheer: false }],
    ["a closed session", { ...at(kitchen, garden), active: false }],
    ["a session whose party has no other open one", at(kitchen, cellar)],
    ["a session outside a party", { ...at(), party: null }],
])("offers nothing to %s", (_, current) => {
    renderInSession(current, <CheersCard />);

    expect(screen.queryByText("cheers.title")).not.toBeInTheDocument();
});
