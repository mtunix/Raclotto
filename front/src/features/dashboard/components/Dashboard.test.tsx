import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Dropdown, Drawer, Modal, Select, Tooltip } from "antd";
import { MemoryRouter } from "react-router";
import { SWRConfig } from "swr";
import { useAuthStore } from "../../../AuthSlice";
import {
  bingo,
  ingredientOfTheHour,
  me,
  partySession,
  partyStats,
  roundEvent,
  session,
  stats,
} from "../../../lib/api/__fixtures__/backendResponses";
import { sessionEvent, tradeData } from "../../../lib/api/__fixtures__/sessionEvents";
import type { BingoGameDto, GetStatsParams, PanDto, SessionDto, StatsDto } from "../../../api/generated/model";
import { FakeTransport } from "../../../lib/api/fakeTransport";
import { setViewportWidth } from "../../../testUtils";
import { setTransport, type Transport } from "../../../lib/api/transport";
import { BingoContext } from "../../../shared/bingo/useBingo";
import { CurrentSessionProvider } from "../../../shared/currentSession";
import { displayName } from "../../../shared/displayName";
import { Dashboard } from "./Dashboard";

let fake: FakeTransport;
let previous: Transport;
let current: SessionDto;

const [kitchen, garden] = partyStats.places.map((place) => place.session);

beforeEach(() => {
  fake = new FakeTransport()
    .on("GET", "/stats", (request: { query?: GetStatsParams }) => (request.query?.party_id ? partyStats : stats))
    .on("GET", "/events/ingredient-of-the-hour", ingredientOfTheHour);
  previous = setTransport(fake);
  current = session;
  useAuthStore.setState({ user: null });
});

afterEach(() => {
  setTransport(previous);
});

/** The browser fills the screen with `element`, or with nothing. */
function fill(element: Element | null) {
  Object.defineProperty(document, "fullscreenElement", { configurable: true, value: element });
  fireEvent(document, new Event("fullscreenchange"));
}
afterEach(() => {
  Reflect.deleteProperty(document, "fullscreenElement");
});

const swrCache = new Map();

function inSession(session: SessionDto, game?: BingoGameDto | null) {
  return (
    <MemoryRouter>
      <SWRConfig value={{ provider: () => swrCache, dedupingInterval: 0 }}>
        <CurrentSessionProvider session={session}>
          <BingoContext value={game}><Dashboard /></BingoContext>
        </CurrentSessionProvider>
      </SWRConfig>
    </MemoryRouter>
  );
}

function renderDashboard() {
  swrCache.clear();
  return render(inSession(current));
}

const statsQueries = () => fake.requests.filter((r) => r.path === "/stats").map((r) => r.query);
const shown = (name: string | null) => displayName(name, (key) => key);
const feed = () => document.querySelector(".dashboard-feed") as HTMLElement;
const card = (title: string) => screen.getByText(title).closest(".dashboard-card") as HTMLElement;
const tile = (title: string) =>
  [...document.querySelectorAll<HTMLElement>(".key-figure")].find((tile) => within(tile).queryByText(title)) as HTMLElement;

describe("the session's live view", () => {
  it("shows how the session's bingo stands, which the party has none of", async () => {
    current = partySession;
    render(inSession(current, bingo.game));

    const bingoCard = within(card("bingo.title"));
    expect(bingoCard.getByRole("link", { name: "bingo.toGame" })).toHaveAttribute("href", `/${partySession.id}/bingo`);
    expect(bingoCard.getByRole("list", { name: "bingo.winners" })).toHaveTextContent(bingo.game!.winners[0].user.name);

    fireEvent.click(await screen.findByText("dashboard.party"));
    await waitFor(() => expect(screen.queryByText("bingo.title")).not.toBeInTheDocument());
  });

  it("is where it starts, from one request for the session's stats", async () => {
    renderDashboard();

    await waitFor(() => expect(statsQueries()[0]).toEqual({ session_key: session.key }));
    expect(fake.requests.map((r) => r.path)).not.toContain("/sessions/recap");
  });

  it("offers no party to a session outside one", async () => {
    renderDashboard();

    await screen.findByText("dashboard.tonight");
    expect(screen.getByText("dashboard.session")).toBeInTheDocument();
    expect(screen.getByText("dashboard.allTime")).toBeInTheDocument();
    expect(screen.queryByText("dashboard.party")).not.toBeInTheDocument();
  });

  it("feeds the newest pans and the session's events, without places", async () => {
    const [newest, older] = stats.pans;
    renderDashboard();

    await waitFor(() => expect(screen.getByText(shown(newest.name))).toBeInTheDocument());
    expect(screen.getByText(shown(older.name))).toBeInTheDocument();
    expect(within(feed()).getAllByText(/dashboard\.rolled/)).toHaveLength(stats.pans.length);
    expect(within(feed()).getByText(/events\.traded\.pan_swap/)).toBeInTheDocument();
    expect(within(feed()).getByText(/events\.types\.ingredient_of_the_hour\.message/)).toBeInTheDocument();
    expect(feed().querySelector(".dashboard-place")).toBeNull();
  });

  it("counts pans, people and ratings", async () => {
    renderDashboard();

    await waitFor(() => expect(within(tile("dashboard.pansTonight")).getByText(String(stats.counters.pan_count))).toBeInTheDocument());
    expect(within(tile("dashboard.atTheTable")).getByText(String(stats.counters.people))).toBeInTheDocument();
    expect(within(tile("dashboard.ratings")).getByText(String(stats.counters.rating_count))).toBeInTheDocument();
  });

  it("ranks tonight's participants by their XP", async () => {
    renderDashboard();

    await screen.findByText(`${stats.standings[0].xp} XP`);
    const standings = card("dashboard.tonight");
    for (const participant of stats.standings) {
      expect(within(standings).getByText(participant.user.name)).toBeInTheDocument();
      expect(within(standings).getByText(`${participant.xp} XP`)).toBeInTheDocument();
    }
  });

  it("shows how to join and the ingredient of the hour", async () => {
    renderDashboard();

    expect(await screen.findByText(`${window.location.origin}/join/${session.join_code}`)).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector(".ingredient-of-the-hour")).not.toBeNull());
    const hour = document.querySelector(".ingredient-of-the-hour") as HTMLElement;
    expect(within(hour).getByText(shown(ingredientOfTheHour.ingredient?.name ?? null))).toBeInTheDocument();
  });

  it("offers no join link without the join code, which only members and admins receive", async () => {
    current = { ...session, join_code: null };
    renderDashboard();

    await screen.findByText("dashboard.tonight");
    expect(screen.queryByText("join.scanToJoin")).not.toBeInTheDocument();
    expect(screen.queryByText(/\/join\//)).not.toBeInTheDocument();
  });

  it("marks a pan rolled with the ingredient of the hour", async () => {
    const [newest, ...rest] = stats.pans;
    fake.on("GET", "/stats", { ...stats, pans: [{ ...newest, ingredient_of_the_hour: true }, ...rest] });
    renderDashboard();

    await waitFor(() => expect(screen.getByText(shown(newest.name))).toBeInTheDocument());
    expect(within(feed()).getByText("ingredientOfTheHour.title")).toBeInTheDocument();
  });

  it("names a big pan's first four ingredients and counts the rest", async () => {
    const [newest] = stats.pans;
    const ingredient = newest.ingredients[0];
    const six = Array.from({ length: 6 }, (_, i) => ({ ...ingredient, id: 900 + i, name: `Ingredient ${i}` }));
    fake.on("GET", "/stats", { ...stats, pans: [{ ...newest, ingredients: six }] });
    renderDashboard();

    await waitFor(() => expect(within(feed()).getByText("Ingredient 3")).toBeInTheDocument());
    expect(within(feed()).queryByText("Ingredient 4")).not.toBeInTheDocument();
    expect(within(feed()).getByText("+2")).toBeInTheDocument();
  });
});

describe("the feed's live region", () => {
  it("is there before a session's first pan, but not before the first answer", async () => {
    fake.on("GET", "/stats", { ...stats, pans: [], events: [] });
    renderDashboard();
    expect(feed()).toBeNull();

    await waitFor(() => expect(feed()).not.toBeNull());

    expect(feed()).toHaveAttribute("aria-live", "polite");
    expect(feed()).toBeEmptyDOMElement();
    expect(screen.getByText("dashboard.feedEmpty")).toBeInTheDocument();
  });
});

describe("the party view", () => {
  beforeEach(() => {
    current = partySession;
  });

  async function showParty() {
    renderDashboard();
    fireEvent.click(await screen.findByText("dashboard.party"));
    await waitFor(() => expect(statsQueries()).toContainEqual({ party_id: partySession.party?.id }));
    await waitFor(() => expect(feed().querySelector(".dashboard-place")).not.toBeNull());
  }

  it("tags each pan and event of the merged feed with its place", async () => {
    await showParty();

    const items = [...feed().querySelectorAll(".dashboard-feed-item")];
    expect(items).toHaveLength(partyStats.pans.length + partyStats.events.length);
    const tags = items.map((item) => item.querySelector(".dashboard-place")?.textContent);
    expect(tags).toContain(kitchen.name);
    expect(tags).toContain(`${garden.name} · dashboard.closed`);
    expect(tags.every(Boolean)).toBe(true);
  });

  it("puts the places head to head, which the session view leaves out", async () => {
    await showParty();

    const headToHead = card("dashboard.headToHead");
    expect(within(headToHead).getAllByRole("columnheader").map((column) => column.textContent)).toEqual([
      kitchen.name,
      `${garden.name} · dashboard.closed`,
    ]);
    fireEvent.click(screen.getByText("dashboard.session"));
    await waitFor(() => expect(screen.queryByText("dashboard.headToHead")).not.toBeInTheDocument());
  });

  it("combines the counters and the standings of every place", async () => {
    await showParty();

    expect(within(tile("dashboard.pansTonight")).getByText(String(partyStats.counters.pan_count))).toBeInTheDocument();
    const standings = card("dashboard.tonight");
    for (const participant of partyStats.standings) {
      expect(within(standings).getByText(`${participant.xp} XP`)).toBeInTheDocument();
    }
  });

  it("ranks the ingredients merged across the places", async () => {
    await showParty();
    fireEvent.click(screen.getByText("dashboard.usage"));

    const [top] = partyStats.ingredients_most_used;
    const used = () => within(card("ingredient.ingredients")).getByRole("tabpanel").querySelector(".dashboard-ingredient-item");
    await waitFor(() => expect(used()).toHaveTextContent(`${shown(top.ingredient.name)}${top.pan_count}`));
  });

  it("shows the join QR of the viewer's own session only", async () => {
    await showParty();

    expect(screen.getAllByText(/\/join\//)).toHaveLength(1);
    expect(screen.getByText(`${window.location.origin}/join/${partySession.join_code}`)).toBeInTheDocument();
  });

  it("returns to the session once it leaves the party", async () => {
    const { rerender } = renderDashboard();
    fireEvent.click(await screen.findByText("dashboard.party"));
    await waitFor(() => expect(statsQueries()).toContainEqual({ party_id: partySession.party?.id }));

    rerender(inSession({ ...partySession, party: null }));

    await waitFor(() => expect(statsQueries().at(-1)).toEqual({ session_key: partySession.key }));
    expect(screen.queryByText("dashboard.party")).not.toBeInTheDocument();
  });
});

describe("all time", () => {
  it("asks for every session's stats and shows the leaderboard", async () => {
    renderDashboard();
    await screen.findByText("dashboard.tonight");

    fireEvent.click(screen.getByText("dashboard.allTime"));

    await waitFor(() => expect(statsQueries()).toContainEqual(undefined));
    for (const entry of stats.leaderboard) {
      expect(await screen.findByText(entry.name)).toBeInTheDocument();
      expect(screen.getByText(String(entry.total_points))).toBeInTheDocument();
    }
    expect(screen.queryByText("dashboard.tonight")).not.toBeInTheDocument();
    expect(screen.queryByText("join.scanToJoin")).not.toBeInTheDocument();
  });
});

it("pans and ingredients the old API left without a name show as unnamed", async () => {
  const [newest, ...rest] = stats.pans;
  const [mostUsed, ...used] = stats.ingredients_most_used;
  const [topRated, ...rated] = stats.ingredients_top_rated;
  fake.on("GET", "/stats", {
    ...stats,
    pans: [{ ...newest, name: null }, ...rest],
    ingredients_most_used: [{ ...mostUsed, ingredient: { ...mostUsed.ingredient, name: null } }, ...used],
    ingredients_top_rated: [{ ...topRated, ingredient: { ...topRated.ingredient, name: null } }, ...rated],
  });
  renderDashboard();

  await waitFor(() => expect(screen.getAllByText("common.unnamed").length).toBeGreaterThanOrEqual(2));
  fireEvent.click(screen.getByText("dashboard.usage"));
  await waitFor(() => expect(screen.getAllByText("common.unnamed").length).toBeGreaterThanOrEqual(3));
});

describe("a greeting", () => {
  it("is offered in the party's view only", async () => {
    current = { ...partySession, may_cheer: true, party: { id: 1, sessions: [kitchen, { ...garden, active: true }] } };
    renderDashboard();
    await screen.findByText("dashboard.tonight");
    expect(screen.queryByText("cheers.title")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("dashboard.party"));

    expect(await screen.findByText("cheers.title")).toBeInTheDocument();
  });

  it("from another table shows on the dashboard itself while that fills the screen, where the page's notice doesn't", async () => {
    fake.on("GET", "/events", [sessionEvent("cheer", { greeting: "cheers", user_name: "Ines", session_name: "Garden" })]);
    renderDashboard();
    await screen.findByText("dashboard.tonight");
    expect(screen.queryByText(/^events\.cheer/)).not.toBeInTheDocument();

    fill(document.querySelector(".dashboard"));

    expect(await screen.findByText(/^events\.cheer\.message/)).toBeInTheDocument();
  });
});

it("keeps the screen on while it fills it", async () => {
  const lock = { release: vi.fn(() => Promise.resolve()) };
  const request = vi.fn(() => Promise.resolve(lock));
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  renderDashboard();
  await screen.findByText("dashboard.tonight");
  expect(request).not.toHaveBeenCalled();

  fill(document.querySelector(".dashboard"));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  fill(null);

  await waitFor(() => expect(lock.release).toHaveBeenCalledTimes(1));
  Reflect.deleteProperty(navigator, "wakeLock");
});

describe("celebrating a roll", () => {
  const [newest] = stats.pans;
  const rolled = (second: number, overrides: Partial<PanDto> = {}): PanDto => ({
    ...newest,
    id: 500 + second,
    name: `Fresh ${second}`,
    timestamp: new Date(new Date(newest.timestamp).getTime() + second * 1000).toISOString(),
    reached_level: null,
    ...overrides,
  });
  const now = (...pans: PanDto[]): StatsDto => ({ ...stats, pans: [...pans.reverse(), ...stats.pans], events: [] });
  const celebrated = () => document.querySelector<HTMLElement>(".dashboard .pan-celebration-card");
  const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
  const lost = () => document.querySelector(".connection-status");
  const unreachable = () => {
    throw new Error("Network Error");
  };
  /** One poll, and as long as the phones play the roll. */
  const HEARD_AND_HELD = 10;

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function open() {
    fake.on("GET", "/stats", now());
    renderDashboard();
    await pass(0.1);
    expect(feed()).toBeInTheDocument();
    expect(celebrated()).toBeNull();
  }

  it("shows it one refresh and the phones' reveal later, inside the dashboard, for five seconds", async () => {
    await open();

    fake.on("GET", "/stats", now(rolled(1)));
    await pass(HEARD_AND_HELD);

    expect(celebrated()).toHaveTextContent("Fresh 1");
    await pass(4.8);
    expect(celebrated()).not.toBeNull();
    await pass(0.3);
    expect(celebrated()).toBeNull();
  });

  it("gives nothing of it away while the phones play it, and then shows everything at once", async () => {
    await open();
    const pan = rolled(1);
    const [leader, ...others] = stats.standings;
    fake.on("GET", "/stats", {
      ...now(pan),
      events: [sessionEvent("golden_pan", { user_id: 1, user_name: "Emil" }, { created_at: pan.timestamp, session_id: pan.session_id })],
      counters: { ...stats.counters, pan_count: 777 },
      standings: [{ ...leader, xp: 98_765 }, ...others],
      ingredients_most_used: [{ ...stats.ingredients_most_used[0], pan_count: 555 }],
    });
    const before = document.querySelector(".dashboard")?.textContent;

    await pass(9.8);
    expect(fake.requests.filter((request) => request.path === "/stats").length).toBeGreaterThan(1);
    expect(document.querySelector(".dashboard")?.textContent).toBe(before);

    await pass(0.2);
    expect(celebrated()).toHaveTextContent("Fresh 1");
    expect(feed()).toHaveTextContent("Fresh 1");
    expect(feed()).toHaveTextContent("events.types.golden_pan.message");
    expect(screen.getByText("777")).toBeInTheDocument();
    expect(screen.getByText(/^98.?765 XP$/)).toBeInTheDocument();
  });

  it("holds back a new ingredient of the hour as well", async () => {
    await open();
    const next = { ...ingredientOfTheHour, chosen_at: rolled(1).timestamp, bonus_xp: 4321 };
    fake.on("GET", "/events/ingredient-of-the-hour", next);
    const hour = () => document.querySelector(".ingredient-of-the-hour");

    await pass(34.8);
    expect(hour()).not.toBeNull();
    expect(hour()).not.toHaveTextContent(/4.?321/);
    await pass(0.3);
    expect(hour()).toHaveTextContent(/4.?321/);
  });

  it("titles a round before its pans, with who rolled it and how many", async () => {
    await open();
    const pan = rolled(1);
    const round = { ...roundEvent, session_id: pan.session_id, created_at: rolled(2).timestamp };

    fake.on("GET", "/stats", { ...now(pan), events: [{ ...round, data: { ...round.data, pans: [{ user_id: 1, pan_id: pan.id }] } }] });
    await pass(HEARD_AND_HELD);

    expect(celebrated()).toHaveTextContent("events.round.title");
    expect(celebrated()).toHaveTextContent("events.round.message");
    expect(celebrated()).not.toHaveTextContent("Fresh 1");
    await pass(3.1);
    expect(celebrated()).toHaveTextContent("Fresh 1");
  });

  it("keeps a card with a level-up for its eight seconds, whatever the polls in between bring", async () => {
    await open();
    const levelUp = rolled(1, { reached_level: newest.reached_level });
    fake.on("GET", "/stats", now(levelUp));
    await pass(HEARD_AND_HELD);
    fake.on("GET", "/stats", now({ ...levelUp, rating: 4 }));

    await pass(7.8);
    expect(celebrated()).toHaveTextContent("Fresh 1");
    await pass(0.4);
    expect(celebrated()).toBeNull();
  });

  it("shows the pan's ingredients, preparation and cheese, and the event its roll caused", async () => {
    await open();
    const pan = rolled(1, { rolled_cheese: true, cheese_level: 7, highlights: ["golden_pan"] });
    fake.on("GET", "/stats", { ...now(pan), events: [sessionEvent("pan_swap", tradeData(), { created_at: pan.timestamp, session_id: pan.session_id })] });
    await pass(HEARD_AND_HELD);

    const card = within(celebrated() as HTMLElement);
    expect(pan.ingredients.length).toBeGreaterThan(1);
    for (const ingredient of pan.ingredients) expect(card.getByText(shown(ingredient.name))).toBeInTheDocument();
    expect(card.getByText(pan.preparation_type?.name ?? "missing")).toBeInTheDocument();
    expect(card.getByText("generate.cheeseLevel: 7")).toBeInTheDocument();
    expect(card.getByText("generate.goldenPan")).toBeInTheDocument();
    expect(card.getByText(/^events\.types\.pan_swap\.message/)).toBeInTheDocument();
  });

  it("shows what the finder's pan promised, though the golden pan was claimed before the poll", async () => {
    await open();
    const pan = rolled(1);
    const claimed = { user_id: 1, user_name: "Emil", claimed_by_user_name: "Finn" };
    fake.on("GET", "/stats", { ...now(pan), events: [sessionEvent("golden_pan", claimed, { created_at: pan.timestamp, session_id: pan.session_id })] });
    await pass(HEARD_AND_HELD);

    expect(celebrated()).toHaveTextContent("events.types.golden_pan.message");
    expect(celebrated()).not.toHaveTextContent("events.goldenPanClaimed");
    expect(feed()).toHaveTextContent("events.goldenPanClaimed");
  });

  it("names the pan's place in the party view", async () => {
    current = partySession;
    await open();
    fake.on("GET", "/stats", partyStats);
    fireEvent.click(screen.getByText("dashboard.party"));
    await pass(0.1);

    const pan = rolled(3600, { session_id: garden.id });
    fake.on("GET", "/stats", { ...partyStats, pans: [pan, ...partyStats.pans] });
    await pass(HEARD_AND_HELD);

    expect(celebrated()?.querySelector(".dashboard-place")).toHaveTextContent(garden.name);
  });

  it("leaves the focus on the close button from one pan to the next", async () => {
    await open();
    fake.on("GET", "/stats", now(rolled(1), rolled(2)));
    await pass(HEARD_AND_HELD);
    const close = screen.getByRole("button", { name: "common.close" });
    close.focus();

    await pass(5.1);

    expect(celebrated()).toHaveTextContent("Fresh 2");
    expect(close).toHaveFocus();
  });

  it.each([
    ["dialog", <Modal key="o" open title="Overlay" />],
    ["drawer", <Drawer key="o" open title="Overlay" />],
    ["dropdown", <Dropdown key="o" open menu={{ items: [{ key: "a", label: "A" }] }}><span>menu</span></Dropdown>],
    ["select", <Select key="o" open options={[{ value: "a", label: "A" }]} />],
    ["tooltip", <Tooltip key="o" open title="Overlay"><span>hint</span></Tooltip>],
  ])("leaves Escape to an open %s", async (_, overlay) => {
    await open();
    fake.on("GET", "/stats", now(rolled(1)));
    await pass(HEARD_AND_HELD);
    const above = render(overlay);
    await pass(0.5);

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(celebrated()).not.toBeNull();

    above.unmount();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(celebrated()).toBeNull();
  });

  it("takes Escape again once a dialog closed, and from one that fullscreen covers", async () => {
    await open();
    const dialog = render(<Modal open transitionName="" maskTransitionName="" title="Overlay" />);
    fake.on("GET", "/stats", now(rolled(1)));
    await pass(HEARD_AND_HELD);
    fill(document.querySelector(".dashboard"));

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(celebrated()).toBeNull();

    fill(null);
    dialog.rerender(<Modal open={false} transitionName="" maskTransitionName="" title="Overlay" />);
    fake.on("GET", "/stats", now(rolled(1), rolled(8)));
    await pass(HEARD_AND_HELD);
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(celebrated()).toBeNull();
  });

  it("still celebrates after more than a minute of unchanged answers", async () => {
    await open();
    await pass(90);

    fake.on("GET", "/stats", now(rolled(1)));
    await pass(HEARD_AND_HELD);

    expect(celebrated()).toHaveTextContent("Fresh 1");
  });

  it("says the level, which the feed doesn't, politely and without taking the focus", async () => {
    await open();
    const status = document.querySelector(".pan-celebration-status");
    expect(status).toBeEmptyDOMElement();

    fake.on("GET", "/stats", now(rolled(1, { reached_level: newest.reached_level })));
    await pass(HEARD_AND_HELD);

    expect(status).toHaveTextContent("dashboard.levelUp");
    expect(within(celebrated() as HTMLElement).getByText("dashboard.levelUp")).toBeInTheDocument();
    expect(document.body).toHaveFocus();
  });

  it("says when it no longer hears from the server, celebrates nothing meanwhile and recovers by itself", async () => {
    await open();
    await pass(10);
    fake.on("GET", "/stats", now(rolled(1)));
    await pass(5);
    fake.on("GET", "/stats", unreachable);
    const live = () => within(feed().closest(".dashboard-card") as HTMLElement).queryByLabelText("dashboard.live");

    // The celebration was still being held back when the answers stopped.
    await pass(6);
    expect(celebrated()).not.toBeNull();
    expect(lost()).toBeEmptyDOMElement();
    expect(live()).not.toBeNull();
    await pass(15);
    expect(lost()).toHaveTextContent("connection.lostSince");
    expect(live()).toBeNull();

    fake.on("GET", "/stats", now(rolled(1), rolled(20)));
    await pass(5.1);
    expect(lost()).toBeEmptyDOMElement();
    expect(live()).not.toBeNull();
    await pass(5.1);
    expect(feed()).toHaveTextContent("Fresh 20");
    await pass(10);

    fake.on("GET", "/stats", now(rolled(1), rolled(20), rolled(40)));
    await pass(HEARD_AND_HELD);
    expect(celebrated()).toHaveTextContent("Fresh 40");
  });

  it("takes a card down with the connection", async () => {
    await open();
    fake.on("GET", "/stats", now(...Array.from({ length: 10 }, (_, i) => rolled(i + 1))));
    await pass(5.1);
    fake.on("GET", "/stats", unreachable);

    await pass(19);
    expect(celebrated()).not.toBeNull();
    await pass(1.5);
    expect(celebrated()).toBeNull();
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(document.body, { key: "Escape" })],
    ["its button", () => fireEvent.click(screen.getByRole("button", { name: "common.close" }))],
  ])("goes with everything queued on %s", async (_, dismiss) => {
    await open();
    fake.on("GET", "/stats", now(rolled(1), rolled(2)));
    await pass(HEARD_AND_HELD);
    expect(celebrated()).toHaveTextContent("Fresh 1");

    dismiss();

    expect(celebrated()).toBeNull();
    await pass(10);
    expect(celebrated()).toBeNull();
  });

  it("leaves a phone's page alone", async () => {
    setViewportWidth(390);
    await open();

    fake.on("GET", "/stats", now(rolled(1)));
    await pass(HEARD_AND_HELD);

    expect(within(feed()).getByText("Fresh 1")).toBeInTheDocument();
    expect(celebrated()).toBeNull();
  });

  it("celebrates on a phone that shows the dashboard full screen, until it leaves it", async () => {
    setViewportWidth(390);
    await open();
    fill(document.querySelector(".dashboard"));
    fake.on("GET", "/stats", now(rolled(1)));
    await pass(HEARD_AND_HELD);
    expect(celebrated()).toHaveTextContent("Fresh 1");

    fill(null);
    expect(celebrated()).toBeNull();
    fill(document.querySelector(".dashboard"));
    expect(celebrated()).toBeNull();
  });

  it("leaves all time alone", async () => {
    await open();
    fireEvent.click(screen.getByText("dashboard.allTime"));
    await pass(0.1);

    fake.on("GET", "/stats", now(rolled(1)));
    await pass(HEARD_AND_HELD);

    expect(within(feed()).getByText("Fresh 1")).toBeInTheDocument();
    expect(celebrated()).toBeNull();
  });
});

describe("the countdown to midnight", () => {
  const countdown = () => document.querySelector(".dashboard .new-year");
  const MIDNIGHT = new Date(2027, 0, 1).getTime();
  const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));

  beforeEach(() => localStorage.clear());
  afterEach(() => void vi.useRealTimers());

  async function open(secondsBefore: number) {
    vi.useFakeTimers({ now: MIDNIGHT - secondsBefore * 1000 });
    renderDashboard();
    await pass(0.01);
  }

  it("shows the last fifteen minutes on a wide screen, but not over all time", async () => {
    await open(600);
    expect(countdown()).toHaveTextContent("newYear.untilMidnight10:00");

    fireEvent.click(screen.getByText("dashboard.allTime"));
    await pass(0.01);
    expect(countdown()).toBeNull();

    await pass(591);
    expect(countdown()).toHaveTextContent("newYear.untilMidnight9");
  });

  it("shows a phone only the last ten seconds, unless the dashboard fills it", async () => {
    setViewportWidth(390);
    await open(600);
    expect(countdown()).toBeNull();

    fill(document.querySelector(".dashboard"));
    await pass(0.01);
    expect(countdown()).toHaveTextContent("newYear.untilMidnight10:00");

    fill(null);
    await pass(0.01);
    expect(countdown()).toBeNull();
    await pass(592);
    expect(countdown()).toHaveTextContent("newYear.untilMidnight8");
  });

  it("has none for a closed session", async () => {
    current = { ...session, active: false };
    await open(5);

    expect(countdown()).toBeNull();
  });

  it("stays beside a pan that is celebrated", async () => {
    await open(100);
    const [newest] = stats.pans;
    const pan = { ...newest, id: 999, name: "Fresh", timestamp: new Date(new Date(newest.timestamp).getTime() + 1000).toISOString() };
    fake.on("GET", "/stats", { ...stats, pans: [pan, ...stats.pans] });
    await pass(10);

    expect(document.querySelector(".pan-celebration-card")).toHaveTextContent("Fresh");
    expect(countdown()).toHaveTextContent("newYear.untilMidnight1:30");
  });
});

describe("on a paired screen", () => {
  const user = { ...me, id: stats.standings[0].user.id };

  function renderOnDisplay(session: SessionDto) {
    swrCache.clear();
    // Outside a router: nothing on it may be a link.
    return render(
      <SWRConfig value={{ provider: () => swrCache, dedupingInterval: 0 }}>
        <CurrentSessionProvider session={session}>
          <BingoContext value={bingo.game}><Dashboard onDisplay /></BingoContext>
        </CurrentSessionProvider>
      </SWRConfig>,
    );
  }

  it("shows the session without links, anything to close or copy, or whoever is signed in to the browser", async () => {
    useAuthStore.setState({ user });
    renderOnDisplay({ ...session, may_manage: false });

    expect(await screen.findByText(`${stats.standings[0].xp} XP`)).toBeInTheDocument();
    expect(screen.getByText("bingo.title")).toBeInTheDocument();
    expect(screen.getByText(`${window.location.origin}/join/${session.join_code}`)).toBeInTheDocument();
    expect(screen.queryByText("dashboard.you")).toBeNull();
    expect(document.querySelector(".dashboard-standing-me")).toBeNull();
    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("shows a greeting to its table, from its stats, but none that went to another of the party", async () => {
    const greeting = (session_id: number, user_name: string) => ({
      ...sessionEvent("cheer", { greeting: "cheers", user_name, session_name: "Garden" }), id: 900 + session_id, session_id,
    });
    const here = { ...partySession, may_cheer: false };
    const elsewhere = greeting(here.id + 1, "Ines");
    fake.on("GET", "/stats", { ...partyStats, events: [elsewhere] });
    const { unmount } = renderOnDisplay(here);
    fireEvent.click(await screen.findByText("dashboard.party"));
    await waitFor(() => expect(within(feed()).getByText(/^events\.cheer/)).toBeInTheDocument());
    const notice = () => document.querySelector(".event-notice");
    expect(notice()).toBeNull();
    expect(screen.queryByText("cheers.title")).toBeNull();
    unmount();

    fake.on("GET", "/stats", { ...partyStats, events: [elsewhere, greeting(here.id, "Ben")] });
    renderOnDisplay(here);

    await waitFor(() => expect(notice()).toHaveTextContent(/^events\.cheer/));
    expect(within(notice() as HTMLElement).queryByRole("button")).toBeNull();
    expect(fake.last("GET", "/events")).toBeUndefined();
  });

  it("names the one session it shows, or lets somebody choose the party, but never all time", async () => {
    const { unmount } = renderOnDisplay(session);
    expect(await screen.findByRole("heading", { name: session.name })).toBeInTheDocument();
    expect(screen.queryByText("dashboard.session")).toBeNull();
    unmount();

    renderOnDisplay(partySession);
    fireEvent.click(await screen.findByText("dashboard.party"));
    await waitFor(() => expect(statsQueries()).toContainEqual({ party_id: partySession.party?.id }));
    expect(screen.queryByText("dashboard.allTime")).toBeNull();
    expect(statsQueries()).not.toContainEqual(undefined);
  });

  it("shows how to join also on a small one, which a phone in somebody's hand doesn't", async () => {
    setViewportWidth(390);
    const { unmount } = renderOnDisplay(session);
    const join = () => screen.getByText(`${window.location.origin}/join/${session.join_code}`).closest(".dashboard-area-join");
    await screen.findByText("dashboard.tonight");
    expect(join()).not.toHaveClass("dashboard-join-col");
    unmount();

    renderDashboard();
    await screen.findByText("dashboard.tonight");
    expect(join()).toHaveClass("dashboard-join-col");
  });

  it("counts down to midnight without a button, also where somebody hid it before", async () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 1).getTime() - 5_000 });
    localStorage.setItem("new_year_hidden", "2027");
    try {
      renderOnDisplay(session);
      await act(() => vi.advanceTimersByTimeAsync(100));

      expect(document.querySelector(".new-year")).toHaveTextContent("newYear.untilMidnight5");
      expect(screen.queryAllByRole("button")).toEqual([]);
    } finally {
      vi.useRealTimers();
      localStorage.clear();
    }
  });

  it("celebrates also on a small one, without a button, and leaves Escape alone", async () => {
    setViewportWidth(390);
    vi.useFakeTimers();
    try {
      renderOnDisplay(session);
      await act(() => vi.advanceTimersByTimeAsync(100));
      const [newest, ...rest] = stats.pans;
      const fresh = { ...newest, id: 5000, name: "Fresh", timestamp: new Date(new Date(newest.timestamp).getTime() + 1000).toISOString() };
      fake.on("GET", "/stats", { ...stats, pans: [fresh, newest, ...rest] });
      await act(() => vi.advanceTimersByTimeAsync(10_100));
      const celebrated = () => document.querySelector(".pan-celebration-card");
      expect(celebrated()).toHaveTextContent("Fresh");

      fireEvent.keyDown(document.body, { key: "Escape" });

      expect(celebrated()).not.toBeNull();
      expect(screen.queryAllByRole("button")).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

it("offers its width only where there is some to cap, so that a phone's buttons stay in one row", async () => {
  setViewportWidth(575);
  const { unmount } = renderDashboard();
  await screen.findByText("dashboard.tonight");
  expect(screen.queryByRole("button", { name: /dashboard\.removeWidthCap/ })).toBeNull();
  unmount();

  setViewportWidth(576);
  renderDashboard();
  expect(await screen.findByRole("button", { name: /dashboard\.removeWidthCap/ })).toBeInTheDocument();
});

describe("the way onto a TV", () => {
  const offer = () => screen.queryByRole("button", { name: "display.onTv" });

  it.each([
    ["is offered to whoever manages the session", { may_manage: true }, true],
    ["is not offered to others", { may_manage: false }, false],
    ["is not offered for a closed session, which pairs none", { may_manage: true, active: false }, false],
  ])("%s", async (_, change, offered) => {
    current = { ...session, ...change };
    render(inSession(current));
    await screen.findByText("dashboard.tonight");

    expect(offer() !== null).toBe(offered);
  });
});
