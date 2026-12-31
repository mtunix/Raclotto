import { useState } from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import type { SessionDto } from "../api/generated/model";
import { session } from "../lib/api/__fixtures__/backendResponses";
import { report } from "../lib/api/changes";
import { FakeTransport } from "../lib/api/fakeTransport";
import { setTransport } from "../lib/api/transport";
import { renderSessionRoutes } from "../testUtils";
import { useCurrentSession } from "./currentSession";

const garden: SessionDto = { ...session, id: session.id + 1, key: "garden", name: "Garden" };
let listed: SessionDto[];

beforeEach(() => {
    listed = [session, garden];
    setTransport(new FakeTransport().on("GET", "/sessions", () => listed));
});

function Draft() {
    const [text, setText] = useState("");
    return <input aria-label={useCurrentSession().name} value={text} onChange={({ target }) => setText(target.value)} />;
}

const type = async () => {
    fireEvent.change(await screen.findByRole("textbox", { name: session.name }), { target: { value: "half a name" } });
};

it("takes nothing of one session along into another", async () => {
    const { router } = renderSessionRoutes([{ index: true, element: <Draft /> }], `/${session.id}`, { sharedCache: true });
    await type();

    await act(() => router.navigate(`/${garden.id}`));

    expect(await screen.findByRole("textbox", { name: "Garden" })).toHaveValue("");
});

it("keeps its views as they are when the session changes", async () => {
    renderSessionRoutes([{ index: true, element: <Draft /> }], `/${session.id}`, { sharedCache: true });
    await type();

    listed = [{ ...session, name: "Renamed", may_manage: false }, garden];
    await act(() => report({ type: "sessionChangedElsewhere" }));

    expect(await screen.findByRole("textbox", { name: "Renamed" })).toHaveValue("half a name");
});
