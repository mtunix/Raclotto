import { type ReactNode, createElement } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { mutate, SWRConfig } from "swr";
import { useListAchievements } from "../../api/generated/endpoints/achievements/achievements";
import { useListCardFrames } from "../../api/generated/endpoints/auth/auth";
import { useGetBingo } from "../../api/generated/endpoints/bingo/bingo";
import { useListDisplays } from "../../api/generated/endpoints/displays/displays";
import {
    useGetIngredientOfTheHour,
    useListEventConfigs,
    useListEvents,
    useListPartyEventConfigs,
} from "../../api/generated/endpoints/events/events";
import { useGetImageGeneration, useGetProfilePictureHistory } from "../../api/generated/endpoints/images/images";
import { useGetAvailableCounts, useListIngredients } from "../../api/generated/endpoints/ingredients/ingredients";
import { useGetPanFilterOptions, useListPans } from "../../api/generated/endpoints/pans/pans";
import { useListPreparationTypes } from "../../api/generated/endpoints/preparation-type/preparation-type";
import {
    useGetMyRecap,
    useGetSessionByKey,
    useGetSessionRecap,
    useListSeatedGuests,
    useListSessionMembers,
    useListSessions,
} from "../../api/generated/endpoints/sessions/sessions";
import { useGetStats } from "../../api/generated/endpoints/stats/stats";
import { useGetUserProfile, useGetUserStats } from "../../api/generated/endpoints/users/users";
import type { PanDto } from "../../api/generated/model";
import {
    achievementStatuses,
    availableCounts,
    bingo,
    cardFrames,
    eventConfigs,
    events,
    imageGeneration,
    ingredientOfTheHour,
    ingredientsForUser,
    panFilterOptions,
    panPage,
    pictureHistory,
    displays,
    prepTypes,
    rollOutcome,
    personalRecap,
    seatedGuest,
    sessionMembers,
    session,
    sessionRecap,
    sessions,
    stats,
    userProfile,
    userStats,
} from "./__fixtures__/backendResponses";
import { sessionEvent } from "./__fixtures__/sessionEvents";
import { ANSWER_MS, type Change, latestIngredients, NoAnswer, onChange, report } from "./changes";
import { FakeTransport } from "./fakeTransport";
import { setTransport, type Transport } from "./transport";

const key = "s1";
const author = 7;
const rater = 8;
const pan: PanDto = { ...panPage.items[0], user_id: author };

type Probe = [hook: () => { data: unknown }, path: string, response: unknown];

const probe = (...args: Probe): Probe => args;

// Every response a change could alter, as the views fetch it.
const cached = {
    pans: probe(() => useListPans({ session_key: key, limit: 1, offset: 0 }), "/pans", panPage),
    filters: probe(() => useGetPanFilterOptions({ session_key: key }), "/pans/filters", panFilterOptions),
    stats: probe(() => useGetStats({ session_key: key }), "/stats", stats),
    recap: probe(() => useGetSessionRecap({ session_key: key }), "/sessions/recap", sessionRecap),
    myRecap: probe(() => useGetMyRecap({ session_key: key }), "/sessions/recap/me", personalRecap),
    achievements: probe(() => useListAchievements(), "/achievements", achievementStatuses),
    frames: probe(() => useListCardFrames(), "/auth/me/frames", cardFrames),
    authorProfile: probe(() => useGetUserProfile(author), `/users/${author}`, userProfile),
    authorStats: probe(() => useGetUserStats(author), `/users/${author}/stats`, userStats),
    raterProfile: probe(() => useGetUserProfile(rater), `/users/${rater}`, userProfile),
    raterStats: probe(() => useGetUserStats(rater), `/users/${rater}/stats`, userStats),
    authorPictures: probe(
        () => useGetProfilePictureHistory(author),
        `/images/profile-picture-history/${author}`,
        pictureHistory,
    ),
    ingredients: probe(() => useListIngredients({ session_key: key }), "/ingredients", ingredientsForUser),
    counts: probe(() => useGetAvailableCounts({ session_key: key }), "/ingredients/available-counts", availableCounts),
    displays: probe(() => useListDisplays({ session_key: key }), "/displays", displays),
    prepTypes: probe(() => useListPreparationTypes({ session_key: key }), "/preparation_type", prepTypes),
    eventConfigs: probe(() => useListEventConfigs({ session_key: key }), "/events/configs", eventConfigs),
    partyEventConfigs: probe(() => useListPartyEventConfigs({ party_id: 1 }), "/events/party-configs", eventConfigs),
    bingo: probe(() => useGetBingo({ session_key: key }), "/bingo", bingo),
    events: probe(() => useListEvents({ session_key: key }), "/events", events),
    ingredientOfTheHour: probe(
        () => useGetIngredientOfTheHour({ session_key: key }),
        "/events/ingredient-of-the-hour",
        ingredientOfTheHour,
    ),
    session: probe(() => useGetSessionByKey({ session_key: key }), "/sessions/by-key", session),
    seatedGuests: probe(() => useListSeatedGuests(session.id), `/sessions/${session.id}/guests`, [seatedGuest]),
    members: probe(() => useListSessionMembers(session.id), `/sessions/${session.id}/members`, sessionMembers),
    sessions: probe(() => useListSessions(), "/sessions", sessions),
    imageGeneration: probe(() => useGetImageGeneration(), "/images/generation", imageGeneration),
};

type Cached = keyof typeof cached;

const rolled = { ...rollOutcome, pan: { ...rollOutcome.pan, user_id: author } };

const table: [string, Change, Cached[]][] = [
    [
        "a roll without events",
        { type: "panRolled", sessionKey: key, outcome: { ...rolled, events: [] } },
        ["pans", "filters", "counts", "authorProfile", "authorStats", "achievements", "frames", "stats", "recap", "myRecap", "bingo", "session", "sessions"],
    ],
    [
        "a roll that picked the ingredient of the hour",
        {
            type: "panRolled",
            sessionKey: key,
            outcome: { ...rolled, events: [sessionEvent("ingredient_of_the_hour", null)] },
        },
        [
            "pans", "filters", "counts", "authorProfile", "authorStats", "achievements", "frames", "stats", "recap", "myRecap", "bingo", "session", "sessions",
            "events", "ingredientOfTheHour",
        ],
    ],
    [
        "a roll with another event",
        { type: "panRolled", sessionKey: key, outcome: { ...rolled, events: [sessionEvent("pan_swap", null)] } },
        ["pans", "filters", "counts", "authorProfile", "authorStats", "achievements", "frames", "stats", "recap", "myRecap", "bingo", "session", "sessions", "events"],
    ],
    [
        "a round for the author",
        { type: "roundRolled", sessionKey: key, round: { pans: [rolled.pan], skipped: [] } },
        [
            "pans", "filters", "authorProfile", "authorStats", "achievements", "frames", "stats", "recap", "myRecap", "bingo",
            "events", "ingredientOfTheHour",
        ],
    ],
    [
        "the author's own pan of a round",
        { type: "panServed", sessionKey: key, pan },
        ["pans", "filters", "authorProfile", "authorStats", "achievements", "frames", "stats", "recap", "myRecap", "bingo"],
    ],
    ["a bingo started, or a card taken", { type: "bingoChanged", sessionKey: key }, ["bingo"]],
    ["a win at bingo one poll heard of", { type: "bingoWon", sessionKey: key }, ["bingo", "events", "stats"]],
    ["a seated guest", { type: "guestSeated", sessionId: session.id }, ["stats", "recap", "myRecap", "seatedGuests", "members"]],
    ["somebody let manage the session too, or no longer", { type: "coHostsChanged", sessionId: session.id, sessionKey: key }, ["members", "session", "sessions", "pans", "filters"]],
    ["a greeting to another table", { type: "cheerSent" }, ["stats"]],
    ["a change to the session its poll heard of", { type: "sessionChangedElsewhere" }, ["sessions", "pans", "filters"]],
    ["a changed photo", { type: "panPhotoChanged", pan }, ["pans", "filters", "stats", "recap", "myRecap"]],
    [
        "a roll that got the golden pan an earlier event promised",
        { type: "panRolled", sessionKey: key, outcome: { ...rolled, pan: { ...rolled.pan, highlights: ["golden_pan"] }, events: [] } },
        ["pans", "filters", "counts", "authorProfile", "authorStats", "achievements", "frames", "stats", "recap", "myRecap", "bingo", "session", "sessions", "events"],
    ],
    [
        "a rating",
        { type: "panRated", pan, raterId: rater },
        [
            "pans", "filters", "achievements", "frames", "stats", "recap", "myRecap", "authorProfile", "authorStats", "raterProfile",
            "raterStats",
        ],
    ],
    [
        "a deleted pan",
        { type: "panDeleted", pan },
        ["filters", "achievements", "stats", "recap", "myRecap", "authorProfile", "authorStats"],
    ],
    ["a profile change", { type: "profileChanged", userId: author }, ["pans", "filters", "authorProfile", "authorPictures"]],
    ["a diet change", { type: "dietChanged" }, ["ingredients", "counts", "ingredientOfTheHour"]],
    ["what they leave out", { type: "leftOutChanged", sessionKey: key }, ["ingredients", "counts", "ingredientOfTheHour"]],
    ["a chosen candidate picture", { type: "candidatePictureChosen", userId: author }, ["authorPictures"]],
    ["a catalog change", { type: "catalogChanged", sessionKey: key }, ["ingredients", "counts", "bingo"]],
    ["a preparation type change", { type: "preparationTypesChanged", sessionKey: key }, ["prepTypes"]],
    ["an event config change", { type: "eventConfigsChanged", sessionKey: key }, ["eventConfigs", "events"]],
    ["a party's event config change", { type: "partyEventConfigsChanged" }, ["eventConfigs", "partyEventConfigs"]],
    ["a dismissed event", { type: "eventDismissed", sessionKey: key }, ["events"]],
    ["a created or reactivated session", { type: "sessionOpened" }, ["sessions"]],
    ["a renamed session", { type: "sessionRenamed", sessionKey: key }, ["session", "sessions"]],
    ["a closed session", { type: "sessionClosed", sessionKey: key }, ["session", "sessions", "stats", "recap", "myRecap"]],
    [
        "a party change",
        { type: "partyChanged", sessionKeys: [key, "elsewhere"] },
        ["session", "sessions", "stats", "recap", "myRecap"],
    ],
    ["a paired or unpaired screen", { type: "displaysChanged", sessionKey: key }, ["displays"]],
    ["a kept account", { type: "accountClaimed" }, ["imageGeneration"]],
];

let fake: FakeTransport;
let previous: Transport;

// The app's own cache, which `report` refreshes.
const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(SWRConfig, { value: { dedupingInterval: 0 } }, children);

beforeEach(async () => {
    await mutate(() => true, undefined, { revalidate: false });
    fake = new FakeTransport();
    previous = setTransport(fake);
});

afterEach(() => {
    setTransport(previous);
});

/** Loads every cached response, then returns the paths fetched again since. */
async function loadAll() {
    for (const [, path, response] of Object.values(cached)) fake.on("GET", path, response);
    for (const [hook] of Object.values(cached)) {
        const { result } = renderHook(hook, { wrapper });
        await waitFor(() => expect(result.current.data).toBeDefined());
    }
    const loaded = fake.requests.length;
    return () => fake.requests.slice(loaded).map((r) => r.path);
}

it.each(table)("%s refetches exactly what it alters", async (_, change, alters) => {
    const refetched = await loadAll();

    await act(() => report(change));

    const expected = alters.map((name) => cached[name][1]);
    await waitFor(() => expect(refetched()).toEqual(expect.arrayContaining(expected)));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect([...refetched()].sort()).toEqual([...expected].sort());
});

it("tells every listener about each change until it unsubscribes", async () => {
    const heard: Change[] = [];
    const stop = onChange((change) => heard.push(change));
    const deleted: Change = { type: "panDeleted", pan };

    await report(deleted);
    stop();
    await report(deleted);

    expect(heard).toEqual([deleted]);
});

it("puts a session's latest ingredients into its cached list, and rejects when there is no answer", async () => {
    await loadAll();
    const [hook, path] = cached.ingredients;
    const { result } = renderHook(hook, { wrapper });
    fake.on("GET", path, []);

    await act(() => latestIngredients(key));
    expect(result.current.data).toEqual([]);
    fake.on("GET", path, () => { throw new Error("offline"); });
    await expect(latestIngredients(key)).rejects.toThrow("offline");
    expect(result.current.data).toEqual([]);
});

it("gives up on a session's latest ingredients when no answer comes for too long, and aborts the request", async () => {
    vi.useFakeTimers();
    try {
        const send = vi.spyOn(fake.on("GET", cached.ingredients[1], () => new Promise(() => {})), "request");
        const failed = vi.fn();
        latestIngredients(key).catch(failed);
        const signal = send.mock.lastCall?.[2]?.signal;
        await vi.advanceTimersByTimeAsync(ANSWER_MS - 1);
        expect(failed).not.toHaveBeenCalled();
        expect(signal?.aborted).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(failed).toHaveBeenCalledExactlyOnceWith(expect.any(NoAnswer));
        expect(signal?.aborted).toBe(true);
    } finally {
        vi.useRealTimers();
    }
});

describe("answers to a session's latest ingredients that come out of order", () => {
    const [hook, path] = cached.ingredients;
    const [older, newer] = [[], ingredientsForUser];

    /** Requests of the ingredients from now on wait for `answer`, in the order they were made. */
    function holdAnswers() {
        const answers: ((ingredients: unknown) => void)[] = [];
        fake.on("GET", path, () => new Promise((resolve) => answers.push(resolve)));
        return (index: number, ingredients: unknown) =>
            act(async () => {
                answers[index](ingredients);
                await new Promise((resolve) => setTimeout(resolve, 0));
            });
    }

    it("leave the newer one in the cached list", async () => {
        await loadAll();
        const { result } = renderHook(hook, { wrapper });
        const answer = holdAnswers();
        const asked = [latestIngredients(key), latestIngredients(key)];

        await answer(1, newer);
        await answer(0, older);

        expect(await Promise.all(asked)).toEqual([older, newer]);
        expect(result.current.data).toEqual(newer);
    });

    it.each<[string, Change]>([
        ["the catalog changed", { type: "catalogChanged", sessionKey: key }],
        ["the diet changed", { type: "dietChanged" }],
    ])("leave what was refetched since %s", async (_, change) => {
        await loadAll();
        const { result } = renderHook(hook, { wrapper });
        const answer = holdAnswers();
        const asked = latestIngredients(key);
        let reported: Promise<void> | undefined;
        act(() => { reported = report(change); });

        await answer(0, older);
        await answer(1, newer);

        await Promise.all([asked, reported]);
        expect(result.current.data).toEqual(newer);
    });
});
