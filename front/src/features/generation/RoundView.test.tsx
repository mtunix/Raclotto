import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { mutate } from "swr";
import { useAuthStore } from "../../AuthSlice";
import {
  availableCounts,
  imageGeneration,
  ingredientsForUser,
  me,
  seatedGuest,
  session,
  stats,
  tableRound,
} from "../../lib/api/__fixtures__/backendResponses";
import { report } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { ALLERGENS, CATEGORIES } from "../../model/diet";
import { MAX_ROUND } from "../../model/limits";
import { renderInSession, renderSessionRoutes, settle } from "../../testUtils";
import { GenerateView } from "./GenerateView/GenerateView";
import { useIngredientStore } from "./GenerateView/ingredientStore";

let fake: FakeTransport;
let previous: Transport;
let table: { id: number; name: string }[];
let guests: { id: number; name: string }[];

const clearCache = () => mutate(() => true, undefined, { revalidate: false });
const guestsPath = `/sessions/${session.id}/guests`;

const [standing] = stats.standings;
const host = { ...me, is_admin: false, id: 1 };

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  await clearCache();
  useIngredientStore.setState({ ingredientCount: 2, sauceCount: 1 });
  table = [{ id: 2, name: "Ben" }, { id: 1, name: "Ada" }];
  guests = [];
  fake = new FakeTransport()
    .on("GET", guestsPath, () => guests.map((guest) => ({ ...seatedGuest, ...guest })))
    .on("GET", "/events", [])
    .on("GET", "/ingredients", ingredientsForUser)
    .on("GET", "/ingredients/available-counts", availableCounts)
    .on("GET", "/images/generation", imageGeneration)
    .on("GET", "/stats", () => ({ ...stats, standings: table.map((user) => ({ ...standing, user: { ...standing.user, profile_picture: null, ...user } })) }))
    .on("POST", "/pans/round", tableRound);
  previous = setTransport(fake);
  useAuthStore.setState({ user: host });
});

afterEach(() => {
  setTransport(previous);
});

const boxes = () => within(screen.getByRole("list", { name: "round.members" })).getAllByRole("checkbox");
const names = () => boxes().map((input) => input.closest("li")?.querySelector(".round-member-name")?.textContent);
/** A failure the backend explains with `code`. */
const refusal = (status: number, code: string) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  return () => {
    throw Object.assign(new Error(code), { response: { status, data: { errors: [{ code: `api_error_code.${code}` }] } } });
  };
};
const noAnswer = () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  return () => {
    throw new Error("offline");
  };
};
/** A tap on a button that is still loading does nothing. */
const answered = () => waitFor(() => {
  expect(document.querySelector(".ant-btn-loading")).toBeNull();
  expect(screen.queryByRole("button", { name: "round.another" }) ?? document.body).toBeEnabled();
});
const roundsAsked = () =>
  fake.requests.filter(({ method, path }) => method === "POST" && path === "/pans/round").map(({ body }) => body as { round_id: string; user_ids: number[] });
const box = (name: string) => screen.findByRole("checkbox", { name });
const rollButton = () => screen.getByRole("button", { name: /round\.roll$/ });

async function openRound() {
  const result = renderInSession(session, <GenerateView />, { sharedCache: true });
  fireEvent.click(await screen.findByRole("tab", { name: "generate.roundMode" }));
  await screen.findByRole("checkbox", { name: table[0].name });
  await waitFor(() => expect(fake.last("GET", "/ingredients/available-counts")).toBeDefined());
  await settle();
  return result;
}

it("is only offered to whoever manages the session", async () => {
  renderInSession({ ...session, may_manage: false }, <GenerateView />);

  expect(await screen.findByRole("tab", { name: "generate.classicMode" })).toBeInTheDocument();
  expect(screen.queryByRole("tab", { name: "generate.roundMode" })).not.toBeInTheDocument();
});

it("leads back to one's own roll once somebody no longer manages the session", async () => {
  let listed = [session];
  fake.on("GET", "/sessions", () => listed);
  renderSessionRoutes([{ index: true, element: <GenerateView /> }], `/${session.id}`, { sharedCache: true });
  fireEvent.click(await screen.findByRole("tab", { name: "generate.roundMode" }));
  await screen.findByRole("checkbox", { name: table[0].name });

  listed = [{ ...session, may_manage: false }];
  await act(() => report({ type: "sessionChangedElsewhere" }));

  expect(screen.queryByRole("tab", { name: "generate.roundMode" })).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "generate.classicMode" })).toHaveAttribute("aria-selected", "true");
});

it("rolls for everyone ticked, by name, with the counts of the classic roll", async () => {
  await openRound();
  expect(names()).toEqual(["Ada", "Ben"]);
  fireEvent.click(await box("Ada"));

  fireEvent.click(rollButton());

  await waitFor(() =>
    expect(fake.last("POST", "/pans/round")).toMatchObject({
      query: { session_key: session.key },
      body: { user_ids: [2], num_fill: 2, num_sauce: 1, roll_cheese: false },
    }),
  );
  expect(await screen.findByText("round.rolled")).toBeInTheDocument();
});

it("keeps who is unticked, and ticks a newcomer", async () => {
  const { unmount } = await openRound();
  fireEvent.click(await box("Ben"));
  unmount();
  table = [...table, { id: 3, name: "Cleo" }];

  await openRound();

  expect(await box("Cleo")).toBeChecked();
  expect(await box("Ada")).toBeChecked();
  expect(await box("Ben")).not.toBeChecked();
});

/** The review opens in place: the kitchen offers none to a host who avoids no allergen. */
async function reviewsInPlace() {
  fireEvent.click(await screen.findByRole("button", { name: "ingredient.reviewTitle" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByText("ingredient.reviewIntro")).toBeInTheDocument();
  expect(dialog.getByRole("heading", { level: 3 })).not.toBeEmptyDOMElement();
}

it("tells the host who got no pan, and lets them check the ingredients", async () => {
  await openRound();
  fireEvent.click(rollButton());

  expect(await screen.findByText("round.skippedUnchecked")).toBeInTheDocument();
  await reviewsInPlace();
});

it("lets the host check the ingredients when nobody can get a pan before", async () => {
  fake.on("POST", "/pans/round", refusal(409, "round_unchecked"));
  await openRound();
  expect(screen.queryByText("round.awaitsCheck")).not.toBeInTheDocument();
  fireEvent.click(rollButton());

  expect(await screen.findByText("round.awaitsCheck")).toBeInTheDocument();
  await reviewsInPlace();

  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByText("round.awaitsCheck")).not.toBeInTheDocument());
});

it("offers no check where none would help", async () => {
  fake.on("POST", "/pans/round", { ...tableRound, skipped: [{ user: seatedGuest, unchecked: 0 }] });
  await openRound();
  fireEvent.click(rollButton());

  expect(await screen.findByText("round.skipped")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "ingredient.reviewTitle" })).not.toBeInTheDocument();
});

it("names nobody by their picture's initial, and sorts numbers as numbers", async () => {
  table = [{ id: 1, name: "Tisch 10" }, { id: 2, name: "Tisch 9" }];
  await openRound();
  expect(names()).toEqual(["Tisch 9", "Tisch 10"]);
  expect(await box("Tisch 9")).toBeInTheDocument();
});

it("sends the preparation type and the cheese that are to be rolled", async () => {
  await openRound();
  fireEvent.click(screen.getByRole("switch", { name: "generate.rollPreparationType" }));
  fireEvent.click(screen.getByRole("switch", { name: "generate.rollCheese" }));
  fireEvent.click(rollButton());

  await waitFor(() => expect(roundsAsked()).toHaveLength(1));
  expect(roundsAsked()[0]).toMatchObject({ roll_prep_type: true, roll_cheese: true });
});

it("refetches what the pans add to", async () => {
  await openRound();
  const before = fake.requests.filter(({ path }) => path === "/stats").length;
  fireEvent.click(rollButton());
  await screen.findByText("round.rolled");
  await waitFor(() => expect(fake.requests.filter(({ path }) => path === "/stats").length).toBeGreaterThan(before));
});

describe("after a round", () => {
  const [ada, ben] = [{ ...seatedGuest, id: 1, name: "Ada" }, { ...seatedGuest, id: 2, name: "Ben" }];

  it("takes a step of its own before everybody is rolled for again", async () => {
    await openRound();
    fireEvent.click(rollButton());
    await screen.findByText("round.rolled");
    expect(screen.queryByRole("button", { name: /round\.roll$/ })).not.toBeInTheDocument();

    await answered();
    fireEvent.click(screen.getByRole("button", { name: "round.another" }));

    expect(rollButton()).toBeEnabled();
    expect(screen.queryByText("round.rolled")).not.toBeInTheDocument();
    expect(roundsAsked()).toHaveLength(1);
  });

  it("rolls for one who was skipped, also after a visit to the ingredients, and keeps the others in mind", async () => {
    fake.on("POST", "/pans/round", { ...tableRound, skipped: [{ user: ada, unchecked: 2 }, { user: ben, unchecked: 1 }] });
    const { unmount } = await openRound();
    fireEvent.click(rollButton());
    await screen.findByText("round.rolled");
    unmount();
    await openRound();

    fake.on("POST", "/pans/round", { pans: tableRound.pans, skipped: [] });
    const buttons = await screen.findAllByRole("button", { name: "round.rollFor" });
    expect(buttons).toHaveLength(2);
    await answered();
    fireEvent.click(buttons[0]);

    await waitFor(() => expect(screen.getAllByRole("button", { name: "round.rollFor" })).toHaveLength(1));
    const [first, second] = roundsAsked();
    expect(second.user_ids).toEqual([ada.id]);
    expect(second.round_id).not.toBe(first.round_id);
  });
});

describe("a round whose answer got lost", () => {
  it("is asked for again with its id, also after a reload, and then said to be there", async () => {
    fake.on("POST", "/pans/round", noAnswer());
    const { unmount } = await openRound();
    fireEvent.click(rollButton());
    expect(await screen.findByText("round.failed")).toBeInTheDocument();
    await answered();
    unmount();
    await openRound();
    fake.on("POST", "/pans/round", refusal(409, "round_already_rolled"));
    fireEvent.click(rollButton());

    expect(await screen.findByText("round.alreadyRolled")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "round.toHistory" })).toBeInTheDocument();
    const [first, again] = roundsAsked();
    expect(first.round_id.length).toBeGreaterThanOrEqual(16);
    expect(again.round_id).toBe(first.round_id);

    // Answered: the next round is another one.
    fake.on("POST", "/pans/round", tableRound);
    await answered();
    fireEvent.click(screen.getByRole("button", { name: "round.another" }));
    fireEvent.click(rollButton());
    expect(await screen.findByText("round.rolled")).toBeInTheDocument();
    expect(roundsAsked()[2].round_id).not.toBe(first.round_id);
  });

  const lose = async () => {
    fake.on("POST", "/pans/round", noAnswer());
    fireEvent.click(rollButton());
    expect(await screen.findByText("round.failed")).toBeInTheDocument();
    await answered();
    fake.on("POST", "/pans/round", tableRound);
  };

  it("is still known in a new tab, but not to whoever signs in next", async () => {
    const { unmount } = await openRound();
    await lose();
    unmount();
    sessionStorage.clear();
    const again = await openRound();
    await lose();
    again.unmount();
    useAuthStore.getState().logout();
    useAuthStore.setState({ user: host });
    await openRound();
    fireEvent.click(rollButton());

    expect(await screen.findByText("round.rolled")).toBeInTheDocument();
    const [first, second, third] = roundsAsked();
    expect(second.round_id).toBe(first.round_id);
    expect(third.round_id).not.toBe(first.round_id);
  });

  describe("in one of two tabs", () => {
    /** Goes to another tab, whose session storage holds `items`; returns what the one left behind holds. */
    const turnTo = async (items: [string, string][]) => {
      const left = Object.entries(sessionStorage) as [string, string][];
      cleanup();
      await clearCache();
      sessionStorage.clear();
      items.forEach(([key, value]) => sessionStorage.setItem(key, value));
      return left;
    };
    const rollForAdaOnly = async () => {
      await openRound();
      fireEvent.click(await box("Ben"));
      fireEvent.click(rollButton());
    };

    it("is still known there once the other tab was told of it, and rolled another", async () => {
      fake.on("GET", "/pans/round", { rolled: true, user_ids: [1, 2] });
      await openRound();
      await lose();
      const first = await turnTo([]);

      await rollForAdaOnly();
      expect(await screen.findByText("round.earlierRolled")).toBeInTheDocument();
      await answered();
      fireEvent.click(rollButton());
      expect(await screen.findByText("round.rolled")).toBeInTheDocument();
      await answered();
      fireEvent.click(screen.getByRole("button", { name: "round.another" }));
      fireEvent.click(await box("Ben"));

      await turnTo(first);
      await openRound();
      fake.on("POST", "/pans/round", refusal(409, "round_already_rolled"));
      fireEvent.click(rollButton());

      expect(await screen.findByText("round.alreadyRolled")).toBeInTheDocument();
      const [lost, other, again] = roundsAsked();
      expect(other.round_id).not.toBe(lost.round_id);
      expect(again).toEqual(lost);
    });

    it("is still known there though the other tab asked while it was under way and heard it wasn't rolled", async () => {
      fake.on("GET", "/pans/round", { rolled: false, user_ids: [] });
      let loseIt: () => void = () => {};
      fake.on("POST", "/pans/round", () => new Promise((_, reject) => (loseIt = () => reject(new Error("offline")))));
      vi.spyOn(console, "error").mockImplementation(() => {});
      await openRound();
      fireEvent.click(rollButton());
      await waitFor(() => expect(roundsAsked()).toHaveLength(1));
      const first = await turnTo([]);

      fake.on("POST", "/pans/round", tableRound);
      await rollForAdaOnly();
      expect(await screen.findByText("round.rolled")).toBeInTheDocument();
      await answered();
      fireEvent.click(screen.getByRole("button", { name: "round.another" }));
      fireEvent.click(await box("Ben"));

      await turnTo(first);
      loseIt();
      await settle();
      await openRound();
      fake.on("POST", "/pans/round", refusal(409, "round_already_rolled"));
      fireEvent.click(rollButton());

      expect(await screen.findByText("round.alreadyRolled")).toBeInTheDocument();
      const [lost, other, again] = roundsAsked();
      expect(other.round_id).not.toBe(lost.round_id);
      expect(again).toEqual(lost);
    });
  });

  it("doesn't pass for another selection: says who got pans, and rolls that one on the next tap", async () => {
    fake.on("GET", "/pans/round", { rolled: true, user_ids: [1, 2] });
    const { unmount } = await openRound();
    await lose();
    unmount();
    // Whoever came since has nothing to do with the round that got lost.
    table = [...table, { id: 3, name: "Cleo" }];
    await openRound();
    const [first] = roundsAsked();
    fireEvent.click(rollButton());

    expect(await screen.findByText("round.earlierRolled")).toBeInTheDocument();
    expect(fake.last("GET", "/pans/round")?.query).toEqual({ session_key: session.key, round_id: first.round_id });
    expect(screen.queryByText("round.alreadyRolled")).not.toBeInTheDocument();
    expect(roundsAsked()).toHaveLength(1);

    await answered();
    fireEvent.click(rollButton());
    expect(await screen.findByText("round.rolled")).toBeInTheDocument();
    expect(screen.queryByText("round.earlierRolled")).not.toBeInTheDocument();
    expect(roundsAsked()[1].user_ids).toHaveLength(3);
    expect(roundsAsked()[1].round_id).not.toBe(first.round_id);
  });

  it("is forgotten at once if it was never rolled, also when only the options differ", async () => {
    fake.on("GET", "/pans/round", { rolled: false, user_ids: [] });
    await openRound();
    await lose();
    fireEvent.click(screen.getByRole("switch", { name: "generate.rollCheese" }));
    fireEvent.click(rollButton());

    expect(await screen.findByText("round.rolled")).toBeInTheDocument();
    const [first, second] = roundsAsked();
    expect(second.round_id).not.toBe(first.round_id);
  });

  it("is kept while nobody can say what became of it", async () => {
    fake.on("GET", "/pans/round", noAnswer());
    await openRound();
    await lose();
    fireEvent.click(await box("Ada"));
    fireEvent.click(rollButton());
    await waitFor(() => expect(fake.last("GET", "/pans/round")).toBeDefined());
    await answered();
    expect(roundsAsked()).toHaveLength(1);

    fireEvent.click(await box("Ada"));
    fireEvent.click(rollButton());
    expect(await screen.findByText("round.rolled")).toBeInTheDocument();
    const [first, second] = roundsAsked();
    expect(second.round_id).toBe(first.round_id);
  });

  it("for one who was skipped is told apart from a roll for the other", async () => {
    const [ada, ben] = [{ ...seatedGuest, id: 1, name: "Ada" }, { ...seatedGuest, id: 2, name: "Ben" }];
    fake.on("GET", "/pans/round", { rolled: true, user_ids: [ada.id] });
    fake.on("POST", "/pans/round", { ...tableRound, skipped: [{ user: ada, unchecked: 2 }, { user: ben, unchecked: 1 }] });
    await openRound();
    fireEvent.click(rollButton());
    await screen.findByText("round.rolled");
    fake.on("POST", "/pans/round", noAnswer());
    await answered();
    fireEvent.click((await screen.findAllByRole("button", { name: "round.rollFor" }))[0]);
    expect(await screen.findByText("round.failed")).toBeInTheDocument();
    await answered();
    fake.on("POST", "/pans/round", tableRound);
    fireEvent.click((await screen.findAllByRole("button", { name: "round.rollFor" }))[1]);

    expect(await screen.findByText("round.earlierRolled")).toBeInTheDocument();
    expect(roundsAsked()).toHaveLength(2);
    await answered();
    fireEvent.click(screen.getByRole("button", { name: "round.rollFor" }));
    await waitFor(() => expect(roundsAsked()[2]?.user_ids).toEqual([ben.id]));
    await settle();
  });
});

it("asks for at least one person", async () => {
  await openRound();
  fireEvent.click(await box("Ada"));
  fireEvent.click(await box("Ben"));
  expect(rollButton()).toBeDisabled();
  expect(screen.getByText("round.nobodyTicked")).toBeInTheDocument();
});

it("says so when more are ticked than a round takes", async () => {
  table = Array.from({ length: MAX_ROUND + 1 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }));
  await openRound();

  expect(rollButton()).toBeDisabled();
  expect(screen.getByText("round.tooMany")).toBeInTheDocument();
  fireEvent.click(await box("User 1"));
  expect(rollButton()).toBeEnabled();
});

describe("seating someone without a phone", () => {
  const seatPath = guestsPath;
  const seatings = () => fake.requests.filter(({ method, path }) => method === "POST" && path === seatPath).map(({ body }) => body);
  const confirm = () => fireEvent.click(screen.getByRole("checkbox", { name: "round.asked" }));

  async function fillIn() {
    await openRound();
    fireEvent.click(screen.getByRole("button", { name: /round\.withoutPhone$/ }));
    fireEvent.change(await screen.findByLabelText("auth.name"), { target: { value: " Finn " } });
  }
  const pick = (...names: string[]) => names.forEach((name) => fireEvent.click(screen.getByRole("button", { name })));
  const submit = () => fireEvent.click(screen.getByRole("button", { name: "round.seat" }));

  it("waits for the host to have asked them, then says every flag and shows them ticked", async () => {
    fake.on("POST", seatPath, () => {
      table = [...table, { id: seatedGuest.id, name: seatedGuest.name }];
      return seatedGuest;
    });
    await fillIn();
    pick("tags.vegetarian", "round.avoidsNone");
    submit();
    expect(await screen.findByText("round.askFirst")).toBeInTheDocument();
    expect(fake.last("POST", seatPath)).toBeUndefined();

    fireEvent.click(screen.getByRole("checkbox", { name: "round.asked" }));
    submit();

    expect(await box(seatedGuest.name)).toBeChecked();
    const body = fake.last("POST", seatPath)?.body as Record<string, unknown>;
    expect(body.name).toBe("Finn");
    expect(Object.keys(body).sort()).toEqual(["name", "same_person", ...CATEGORIES, ...ALLERGENS].sort());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("says in the form that the name is taken", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("POST", seatPath, () => {
      throw Object.assign(new Error("taken"), { status: 400 });
    });
    await fillIn();
    pick("tags.vegan", "round.avoidsNone");
    fireEvent.click(screen.getByRole("checkbox", { name: "round.asked" }));
    submit();

    expect(await screen.findByText("round.nameTaken")).toBeInTheDocument();
    expect(screen.getByLabelText("auth.name")).toHaveValue(" Finn ");
  });

  it("sends what was picked: an allergen they avoid, and all that eating meat includes", async () => {
    fake.on("POST", seatPath, seatedGuest);
    await fillIn();
    pick("tags.nuts", "tags.meat");
    expect(await screen.findByText("round.summary")).toBeInTheDocument();
    confirm();
    submit();

    await waitFor(() => expect(seatings()).toHaveLength(1));
    expect(seatings()[0]).toEqual({
      name: "Finn", same_person: false,
      meat: true, vegetarian: true, vegan: true, fish: false,
      histamine: true, gluten: true, fructose: true, lactose: true, nuts: false, egg: true, shellfish: true,
    });
  });

  it("keeps what was said of them when somebody else changes the session meanwhile", async () => {
    let listed = [session];
    fake.on("GET", "/sessions", () => listed).on("POST", seatPath, seatedGuest);
    renderSessionRoutes([{ index: true, element: <GenerateView /> }], `/${session.id}`, { sharedCache: true });
    fireEvent.click(await screen.findByRole("tab", { name: "generate.roundMode" }));
    fireEvent.click(await screen.findByRole("button", { name: /round\.withoutPhone$/ }));
    fireEvent.change(await screen.findByLabelText("auth.name"), { target: { value: "Finn" } });
    pick("tags.vegan", "tags.nuts");
    confirm();

    listed = [{ ...session, name: "Renamed" }];
    await act(() => report({ type: "sessionChangedElsewhere" }));
    submit();

    await waitFor(() => expect(seatings()).toMatchObject([{ name: "Finn", vegan: true, nuts: false, egg: true }]));
  });

  it("wants another look when the diet changes after they were asked", async () => {
    await fillIn();
    pick("tags.vegan", "tags.nuts");
    confirm();
    pick("tags.egg");
    submit();

    expect(await screen.findByText("round.askFirst")).toBeInTheDocument();
    expect(seatings()).toEqual([]);
  });

  it("replaces a diet from before only once it is said to be the same person", async () => {
    fake.on("POST", seatPath, refusal(409, "guest_known"));
    await fillIn();
    pick("tags.vegan", "tags.nuts");
    confirm();
    submit();
    expect(await screen.findByText("round.guestKnown")).toBeInTheDocument();
    expect(seatings()).toHaveLength(1);

    // Another name is another person.
    fireEvent.change(screen.getByLabelText("auth.name"), { target: { value: "Finn 2" } });
    expect(screen.queryByText("round.guestKnown")).not.toBeInTheDocument();
    submit();
    fireEvent.click(await screen.findByRole("button", { name: "round.samePerson" }));

    await waitFor(() => expect(seatings()).toHaveLength(3));
    expect(seatings()).toMatchObject([
      { name: "Finn", same_person: false },
      { name: "Finn 2", same_person: false },
      { name: "Finn 2", same_person: true, nuts: false },
    ]);
  });

  it("states a seated guest's diet anew, and nobody else's", async () => {
    guests = [table[0]];
    fake.on("POST", seatPath, seatedGuest);
    await openRound();
    fireEvent.click(await screen.findByRole("button", { name: "round.changeDietOf" }));
    expect(screen.getAllByRole("button", { name: "round.changeDietOf" })).toHaveLength(1);
    expect(await screen.findByLabelText("auth.name")).toHaveValue("Ben");
    expect(screen.getByLabelText("auth.name")).toHaveAttribute("readonly");
    // Nothing reads like what is stored, and nothing is saved that wasn't said.
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(12);
    expect(screen.queryAllByRole("button", { pressed: true })).toEqual([]);
    expect(screen.getByText("round.correctWarning")).toBeInTheDocument();
    expect(screen.queryByText(/round\.summary/)).not.toBeInTheDocument();
    const save = () => fireEvent.click(screen.getByRole("button", { name: "round.correct" }));
    pick("tags.fish");
    confirm();
    save();
    expect(await screen.findByText("round.eatsFirst")).toBeInTheDocument();
    expect(screen.getByText("round.avoidsFirst")).toBeInTheDocument();

    pick("tags.vegetarian", "tags.egg", "tags.egg");
    confirm();
    save();
    // Taken back isn't "none".
    await waitFor(() => expect(screen.queryByText("round.eatsFirst")).not.toBeInTheDocument());
    expect(await screen.findByText("round.avoidsFirst")).toBeInTheDocument();
    expect(seatings()).toEqual([]);

    pick("round.avoidsNone", "tags.egg");
    confirm();
    save();

    await waitFor(() => expect(seatings()).toMatchObject([{ name: "Ben", same_person: true, egg: false, nuts: true, fish: true, meat: false }]));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows them once they are at the table although the answer got lost", async () => {
    const lost = noAnswer();
    fake.on("POST", seatPath, () => {
      table = [...table, { id: 3, name: "Finn" }];
      return lost();
    });
    await fillIn();
    pick("tags.vegan", "round.avoidsNone");
    confirm();
    submit();

    expect(await screen.findByText("round.seatFailed")).toBeInTheDocument();
    expect(await screen.findByRole("checkbox", { name: "Finn", hidden: true })).toBeChecked();
  });
});
