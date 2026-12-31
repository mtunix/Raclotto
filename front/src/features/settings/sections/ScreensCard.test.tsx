import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { mutate } from "swr";
import type { DisplayDto } from "../../../api/generated/model";
import { displays, session } from "../../../lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "../../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../../lib/api/transport";
import { formatDateTime } from "../../../lib/language";
import { renderRoute, settle } from "../../../testUtils";
import { ScreensCard } from "./ScreensCard";

let fake: FakeTransport;
let previous: Transport;
let listed: DisplayDto[];

const [display] = displays;

beforeEach(async () => {
    await mutate(() => true, undefined, { revalidate: false });
    listed = [];
    fake = new FakeTransport().on("GET", "/displays", () => listed);
    previous = setTransport(fake);
});
afterEach(() => void setTransport(previous));

async function open(...paired: DisplayDto[]) {
    listed = paired;
    renderRoute(<ScreensCard session={session} />, { sharedCache: true });
    await settle();
}

const field = () => screen.getByRole("textbox", { name: "display.code" });
const pairButton = () => screen.getByRole("button", { name: "display.pair" });

it("pairs the screen that shows the code, and then lists it", async () => {
    await open();
    expect(screen.getByText("display.none")).toBeInTheDocument();
    expect(pairButton()).toBeDisabled();
    fake.on("POST", "/displays/pair", () => {
        listed = [display];
        return display;
    });

    fireEvent.change(field(), { target: { value: "acd efh" } });
    expect(field()).toHaveValue("ACD EFH");
    fireEvent.click(pairButton());

    expect(await screen.findByText("display.pairedBy")).toBeInTheDocument();
    expect(fake.last("POST", "/displays/pair")?.body).toEqual({ session_key: session.key, code: "ACD EFH" });
    await waitFor(() => expect(field()).toHaveValue(""));
});

it("says beside the field that the code isn't valid, and leaves it there to correct", async () => {
    await open();
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("POST", "/displays/pair", () => {
        throw Object.assign(new Error("Request failed with status code 400"), {
            response: { status: 400, data: { errors: [{ code: "api_error_code.pairing_code_unknown" }] } },
        });
    });

    fireEvent.change(field(), { target: { value: "ACDEFX" } });
    fireEvent.keyDown(field(), { key: "Enter", code: "Enter", keyCode: 13 });

    expect(await screen.findByText("apiError.api_error_code.pairing_code_unknown")).toBeInTheDocument();
    expect(field()).toHaveValue("ACDEFX");
});

it("unpairs a screen only on the second click", async () => {
    await open(display);
    fake.on("DELETE", `/displays/${display.id}`, () => {
        listed = [];
    });
    const unpair = () => screen.getByRole("button", { name: /display\.unpair/ });

    fireEvent.click(unpair());
    expect(fake.last("DELETE", `/displays/${display.id}`)).toBeUndefined();
    fireEvent.click(unpair());

    expect(await screen.findByText("display.none")).toBeInTheDocument();
});

it("tells screens apart by when they were paired, to the second, and by whom", async () => {
    const times = ["2026-12-31T19:42:05", "2026-12-31T19:42:31"];
    await open({ ...display, id: 1, paired_at: times[0] }, { ...display, id: 2, paired_at: times[1], paired_by: null });

    const [first, second] = times.map((time) => screen.getByText(formatDateTime(time, undefined)).closest("li")!);
    expect(first).toHaveTextContent("display.pairedBy");
    expect(second).toHaveTextContent("display.pairedAt");
    expect(within(first).getByRole("button").getAttribute("aria-label")).toContain(formatDateTime(times[0], undefined));
});
