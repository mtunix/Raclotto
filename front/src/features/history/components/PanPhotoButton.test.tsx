import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { useAuthStore } from "../../../AuthSlice";
import type { PanDto } from "../../../api/generated/model";
import { me, panPage } from "../../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../../lib/api/changes";
import { FakeTransport } from "../../../lib/api/fakeTransport";
import { setTransport } from "../../../lib/api/transport";
import { renderRoute, settle } from "../../../testUtils";
import { PanPhotoButton } from "./PanPhotoButton";

const shrink = vi.hoisted(() => ({ photo: (): Promise<string> => Promise.resolve("data:image/jpeg;base64,/9j/") }));
// jsdom decodes no pictures; the end-to-end test shrinks a real one.
vi.mock("../photoFile", () => ({ shrinkPhoto: () => shrink.photo() }));

const user = { ...me, is_admin: false };
const own: PanDto = { ...panPage.items[0], user_id: me.id, session_active: true, session_creator_id: null, photo: null };
const photographed: PanDto = { ...own, photo: "/api/pictures/new" };
const path = `/pans/${own.id}/photo`;

let fake: FakeTransport;
let reported: Change[];
let stopHearing: () => void;

beforeEach(() => {
    shrink.photo = () => Promise.resolve("data:image/jpeg;base64,/9j/");
    fake = new FakeTransport().on("PUT", path, photographed).on("DELETE", path, own);
    setTransport(fake);
    reported = [];
    stopHearing = onChange((change) => reported.push(change));
    useAuthStore.setState({ user });
});

afterEach(() => stopHearing());

const camera = () => screen.queryByRole("button", { name: "panPhoto.title" });

async function openDialog(pan: PanDto): Promise<HTMLElement> {
    renderRoute(<PanPhotoButton pan={pan} />);
    fireEvent.click(camera()!);
    return screen.findByRole("dialog");
}

function pick(dialog: HTMLElement, file = new File(["photo"], "pan.jpg", { type: "image/jpeg" })) {
    fireEvent.change(dialog.querySelectorAll('input[type="file"]')[1], { target: { files: [file] } });
}

it.each([
    ["their own pan", own, ["panPhoto.take", "panPhoto.choose"]],
    ["their own pan with a photo", photographed, ["panPhoto.take", "panPhoto.choose", "panPhoto.remove"]],
    ["their own photo in a closed session", { ...photographed, session_active: false }, ["panPhoto.remove"]],
    ["someone's photo in a session they opened", { ...photographed, user_id: 99, session_creator_id: me.id }, ["panPhoto.remove"]],
])("offers the user what they may do with %s", async (_, pan, offered) => {
    const dialog = await openDialog(pan);
    const buttons = within(dialog).getAllByRole("button").map((button) => button.textContent).filter(Boolean);
    expect(buttons).toEqual(offered);
    // Said to whoever is about to add one.
    const notice = within(dialog).queryByText("panPhoto.notice");
    if (!offered.includes("panPhoto.take")) {
        expect(notice).not.toBeInTheDocument();
        return;
    }
    const take = within(dialog).getByRole("button", { name: /panPhoto\.take/ });
    expect(notice!.compareDocumentPosition(take)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(notice).not.toHaveClass("ant-typography-secondary");
});

it("offers nothing on someone else's pan, on theirs once closed without a photo, or for an admin to add", () => {
    for (const pan of [{ ...photographed, user_id: 99 }, { ...own, session_active: false }, { ...own, user_id: 99, session_creator_id: me.id }]) {
        const { unmount } = renderRoute(<PanPhotoButton pan={pan} />);
        expect(camera()).not.toBeInTheDocument();
        unmount();
    }
    useAuthStore.setState({ user: { ...user, is_admin: true } });
    const { unmount } = renderRoute(<PanPhotoButton pan={{ ...own, user_id: 99 }} />);
    expect(camera()).not.toBeInTheDocument();
    unmount();
    renderRoute(<PanPhotoButton pan={{ ...photographed, user_id: 99 }} />);
    expect(camera()).toBeInTheDocument();
});

it("sends the photo, says so, reports the pan with it and closes", async () => {
    pick(await openDialog(own));

    expect(await screen.findByText("panPhoto.saved")).toBeInTheDocument();
    expect(fake.last("PUT", path)?.body).toEqual({ photo: "data:image/jpeg;base64,/9j/" });
    expect(reported).toEqual([{ type: "panPhotoChanged", pan: photographed }]);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("takes no second photo while the first is on its way over a slow line", async () => {
    let answer: (pan: PanDto) => void = () => {};
    fake.on("PUT", path, () => new Promise<PanDto>((resolve) => { answer = resolve; }));
    const dialog = await openDialog(own);
    pick(dialog);
    await waitFor(() => expect(fake.requests).toHaveLength(1));

    for (const name of [/panPhoto\.take/, /panPhoto\.choose/]) expect(within(dialog).getByRole("button", { name })).toBeDisabled();
    expect(camera() ?? screen.getByTitle("panPhoto.title")).toHaveClass("ant-btn-loading");

    act(() => answer(photographed));
    expect(await screen.findByText("panPhoto.saved")).toBeInTheDocument();
});

it("says that a photo can't be opened, and sends nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    shrink.photo = () => Promise.reject(new DOMException("", "EncodingError"));
    const dialog = await openDialog(own);
    pick(dialog, new File(["heic"], "pan.heic", { type: "image/heic" }));

    expect(await screen.findByText("panPhoto.unreadable")).toBeInTheDocument();
    await settle();
    expect(fake.requests).toEqual([]);
    expect(dialog).toBeInTheDocument();
});

it("says that saving failed and leaves the dialog open to try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("PUT", path, () => { throw new Error("offline"); });
    const dialog = await openDialog(own);
    pick(dialog);

    expect(await screen.findByText("panPhoto.failed")).toBeInTheDocument();
    expect(reported).toEqual([]);
    expect(within(dialog).getByRole("button", { name: /panPhoto\.take/ })).toBeEnabled();
});

const removeButton = (dialog: HTMLElement) => within(dialog).getByRole("button", { name: /panPhoto\.remove/ });

/** Asks to remove the photo and answers the question with `answer`. */
async function askToRemove(dialog: HTMLElement, answer: string) {
    fireEvent.click(removeButton(dialog));
    const question = (await screen.findAllByText("panPhoto.removeConfirmTitle"))[0].closest<HTMLElement>('[role="dialog"]')!;
    fireEvent.click(within(question).getByRole("button", { name: answer }));
}

it("removes the photo only once the question is answered, and reports the pan without it", async () => {
    const dialog = await openDialog(photographed);
    await askToRemove(dialog, "common.cancel");
    await settle();
    expect(fake.requests).toEqual([]);

    await askToRemove(dialog, "panPhoto.removeConfirm");
    expect(await screen.findByText("panPhoto.removed")).toBeInTheDocument();
    expect(reported).toEqual([{ type: "panPhotoChanged", pan: own }]);
});

it.each([
    ["someone else's", { ...photographed, user_id: 99, session_creator_id: me.id }],
    ["their own, in a closed session", { ...photographed, session_active: false }],
])("keeps the keyboard in place once the camera is gone with the photo: %s", async (_, pan) => {
    function Card() {
        const [shown, setShown] = useState<PanDto>(pan);
        useEffect(() => onChange(() => act(() => setShown({ ...pan, photo: null }))), []);
        return <PanPhotoButton pan={shown} />;
    }
    renderRoute(<Card />);
    fireEvent.click(camera()!);
    await askToRemove(await screen.findByRole("dialog"), "panPhoto.removeConfirm");

    await waitFor(() => expect(camera()).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toHaveClass("pan-photo-removed"));
    expect(document.activeElement).toHaveTextContent("panPhoto.removed");
});

it("says in the dialog what is underway", async () => {
    let shrunk: (photo: string) => void = () => {};
    let answer: (pan: PanDto) => void = () => {};
    shrink.photo = () => new Promise((resolve) => { shrunk = resolve; });
    fake.on("PUT", path, () => new Promise<PanDto>((resolve) => { answer = resolve; }));
    const dialog = await openDialog(own);
    const status = within(dialog).getByRole("status");
    expect(status).toBeEmptyDOMElement();

    pick(dialog);
    await waitFor(() => expect(status).toHaveTextContent("panPhoto.preparing"));
    act(() => shrunk("data:image/jpeg;base64,/9j/"));
    await waitFor(() => expect(status).toHaveTextContent("panPhoto.uploading"));
    act(() => answer(photographed));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});
