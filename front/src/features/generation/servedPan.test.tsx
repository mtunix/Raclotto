import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useAuthStore } from "../../AuthSlice";
import type { PanDto } from "../../api/generated/model";
import {
  availableCounts,
  imageGeneration,
  ingredientsForUser,
  me,
  rating,
  rollOutcome,
  roundEvent,
  session,
} from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { renderRoutes, settle } from "../../testUtils";
import { CurrentSessionProvider } from "../../shared/currentSession";
import { GenerateView } from "./GenerateView/GenerateView";

const PAN_NAME = "Round Pan";
const own: PanDto = { ...rollOutcome.pan, id: 41, name: PAN_NAME, user_id: me.id, session_id: session.id, reached_level: null, ratings: [] };
const event = { ...roundEvent, id: 12, data: { ...roundEvent.data, pans: [{ user_id: me.id, pan_id: own.id }] } };
const dismissPath = `/events/${event.id}/dismiss`;

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
  fake = new FakeTransport()
    .on("GET", "/ingredients", ingredientsForUser)
    .on("GET", "/ingredients/available-counts", availableCounts)
    .on("GET", "/images/generation", imageGeneration)
    .on("GET", "/auth/me", { ...me, experience_points: 777 })
    .on("GET", "/events", [event])
    .on("GET", `/pans/${own.id}`, own)
    .on("POST", dismissPath, undefined)
    .on("POST", "/ratings", rating);
  previous = setTransport(fake);
  useAuthStore.setState({ user: me, token: "token" });
});

afterEach(() => {
  setTransport(previous);
});

function open(panId: number | string = own.id) {
  const element = <CurrentSessionProvider session={session}><GenerateView /></CurrentSessionProvider>;
  return renderRoutes([{ path: "/generate", element }], `/generate?pan=${panId}`, { sharedCache: true }).router;
}

it("shows the pan as a result, to rate at once, and settles notice, address and XP", async () => {
  const reported: Change[] = [];
  const stopListening = onChange((change) => reported.push(change));
  const router = open();

  expect((await screen.findAllByText(PAN_NAME)).length).toBeGreaterThan(0);
  await waitFor(() => expect(router.state.location.search).toBe(""));
  await waitFor(() => expect(fake.last("POST", dismissPath)).toBeDefined());
  await waitFor(() => expect(useAuthStore.getState().user?.experience_points).toBe(777));
  // The pan is there already; nothing is rolled.
  expect(fake.last("POST", "/pans/generate")).toBeUndefined();

  // It adds to what the page showed before.
  expect(reported).toContainEqual({ type: "panServed", sessionKey: session.key, pan: own });

  fireEvent.click(screen.getAllByRole("radio")[3]);
  await waitFor(() => expect(fake.last("POST", "/ratings")?.body).toMatchObject({ pan_id: own.id }));
  await settle();
  stopListening();
});

it("shows the stars the user gave it already", async () => {
  fake.on("GET", `/pans/${own.id}`, { ...own, ratings: [{ ...rating, pan_id: own.id, user_id: me.id, rating: 4 }, { ...rating, user_id: 99, rating: 1 }] });
  open();

  await screen.findAllByText(PAN_NAME);
  expect(document.querySelectorAll(".ant-rate-star-full")).toHaveLength(4);
  await settle();
});

it("leaves a running bandit spin alone, and keeps the notice", async () => {
  let deliver = () => {};
  fake
    .on("GET", `/pans/${own.id}`, () => new Promise((resolve) => (deliver = () => resolve(own))))
    .on("POST", "/pans/generate/bandit", () => new Promise(() => {}));
  const router = open();
  fireEvent.click(await screen.findByRole("tab", { name: "generate.banditMode" }));
  fireEvent.click(await screen.findByRole("button", { name: "generate.decrease" }));
  fireEvent.click(screen.getByRole("button", { name: "generate.banditSpin" }));
  await waitFor(() => expect(fake.last("POST", "/pans/generate/bandit")).toBeDefined());

  act(deliver);

  await waitFor(() => expect(router.state.location.search).toBe(""));
  expect(screen.queryByText(PAN_NAME)).not.toBeInTheDocument();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  await settle();
  expect(fake.last("POST", dismissPath)).toBeUndefined();
});

it.each([
  ["somebody else's", { ...own, user_id: me.id + 1 }],
  ["another session's", { ...own, session_id: session.id + 1 }],
])("shows no pan that is %s by now, and drops the notice", async (_, pan) => {
  fake.on("GET", `/pans/${own.id}`, pan);
  const router = open();

  expect(await screen.findByText("round.panGone")).toBeInTheDocument();
  await waitFor(() => expect(fake.last("POST", dismissPath)).toBeDefined());
  expect(screen.queryByText(PAN_NAME)).not.toBeInTheDocument();
  await waitFor(() => expect(router.state.location.search).toBe(""));
});

it("says that a deleted pan is gone", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fake.on("GET", `/pans/${own.id}`, () => {
    throw Object.assign(new Error("gone"), { status: 404 });
  });
  open();

  expect(await screen.findByText("round.panGone")).toBeInTheDocument();
  await waitFor(() => expect(fake.last("POST", dismissPath)).toBeDefined());
});

it("keeps the notice when the pan couldn't be loaded", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fake.on("GET", `/pans/${own.id}`, () => {
    throw Object.assign(new Error("offline"), { status: 503 });
  });
  const router = open();

  expect(await screen.findByText("round.panFailed")).toBeInTheDocument();
  await waitFor(() => expect(router.state.location.search).toBe(""));
  expect(fake.last("POST", dismissPath)).toBeUndefined();
});
