import { mutate } from "swr";
import { getListAchievementsKey } from "../../api/generated/endpoints/achievements/achievements";
import { getListCardFramesKey } from "../../api/generated/endpoints/auth/auth";
import { getGetBingoKey } from "../../api/generated/endpoints/bingo/bingo";
import { getListDisplaysKey } from "../../api/generated/endpoints/displays/displays";
import {
    getGetIngredientOfTheHourKey,
    getListEventConfigsKey,
    getListEventsKey,
    getListPartyEventConfigsKey,
} from "../../api/generated/endpoints/events/events";
import {
    getGetImageGenerationKey,
    getGetProfilePictureHistoryKey,
} from "../../api/generated/endpoints/images/images";
import { getGetAvailableCountsKey, getListIngredientsKey } from "../../api/generated/endpoints/ingredients/ingredients";
import { getGetPanFilterOptionsKey, getListPansKey } from "../../api/generated/endpoints/pans/pans";
import { getListPreparationTypesKey } from "../../api/generated/endpoints/preparation-type/preparation-type";
import {
    getGetSessionByKeyKey,
    getGetMyRecapKey,
    getGetSessionRecapKey,
    getListSeatedGuestsKey,
    getListSessionMembersKey,
    getListSessionsKey,
} from "../../api/generated/endpoints/sessions/sessions";
import { getGetStatsKey } from "../../api/generated/endpoints/stats/stats";
import { getGetUserProfileKey, getGetUserStatsKey } from "../../api/generated/endpoints/users/users";
import { EventType, type IngredientForUserDto, type PanDto, type RollOutcomeDto, type RoundDto } from "../../api/generated/model";
import { orvalMutator } from "./orvalMutator";

/**
 * Something the signed-in user changed. Callers report what happened; `report` knows which cached
 * responses that alters and refetches them, and tells the mounted lists that keep pans of their own.
 */
export type Change =
    | { type: "panRolled"; sessionKey: string; outcome: RollOutcomeDto }
    /** The signed-in user rolled for others, maybe for themselves too. */
    | { type: "roundRolled"; sessionKey: string; round: RoundDto }
    /** The signed-in user saw the pan somebody's round got them. */
    | { type: "panServed"; sessionKey: string; pan: PanDto }
    /** The signed-in user started a bingo game, or got a card in the running one. */
    | { type: "bingoChanged"; sessionKey: string }
    /** One of the polls told of somebody's win at bingo, which the others would only find out seconds later. */
    | { type: "bingoWon"; sessionKey: string }
    /** Somebody without a phone was added, or their diet stated anew. */
    | { type: "guestSeated"; sessionId: number }
    /** `pan` as it is after the rating, with its new average. */
    | { type: "panRated"; pan: PanDto; raterId: number | null }
    | { type: "panDeleted"; pan: PanDto }
    /** `pan` as it is with its new photo, or without one. */
    | { type: "panPhotoChanged"; pan: PanDto }
    /** Their name, picture or card decoration, which their pans show too. */
    | { type: "profileChanged"; userId: number }
    /** What they eat or tolerate, which every session's ingredients are marked and counted by. */
    | { type: "dietChanged" }
    /** What they leave out of their pans in the session, which its ingredients are marked and counted by for them. */
    | { type: "leftOutChanged"; sessionKey: string }
    | { type: "candidatePictureChosen"; userId: number }
    | { type: "catalogChanged"; sessionKey: string }
    | { type: "preparationTypesChanged"; sessionKey: string }
    | { type: "eventConfigsChanged"; sessionKey: string }
    /** A party's own configs, which every session of it shows as its effective ones. */
    | { type: "partyEventConfigsChanged" }
    | { type: "eventDismissed"; sessionKey: string }
    /** Created or reactivated: every session list shows it from now on. */
    | { type: "sessionOpened" }
    | { type: "sessionRenamed"; sessionKey: string }
    /** Somebody was let manage the session too, or no longer; maybe the user themselves, who stepped down. */
    | { type: "coHostsChanged"; sessionId: number; sessionKey: string }
    /** The poll of the session told of a change somebody else made: its name, its party, or what the user may do. */
    | { type: "sessionChangedElsewhere" }
    | { type: "sessionClosed"; sessionKey: string }
    /** Sessions linked into a party or taken out of one; every session of the party before and after. */
    | { type: "partyChanged"; sessionKeys: string[] }
    /** A screen paired with the session, or unpaired. */
    | { type: "displaysChanged"; sessionKey: string }
    /** A greeting went out to another table of the party, whose dashboard tells of it. */
    | { type: "cheerSent" }
    /** A guest set a password; generating pictures is theirs now. */
    | { type: "accountClaimed" };

type Listener = (change: Change) => void;

const listeners = new Set<Listener>();

/** Hear every change reported from now on; returns the unsubscribe. */
export function onChange(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** Tells the listeners, then resolves once everything the change alters is refetched. */
export async function report(change: Change): Promise<void> {
    listeners.forEach((listener) => listener(change));
    await Promise.all(refetches(change));
}

/** How long an answer may take before it counts as none; the transport itself waits as long as the browser does. */
export const ANSWER_MS = 10_000;

/** No answer came within `ANSWER_MS`. */
export class NoAnswer extends Error {}

/** Gives up on `send` by its signal, so that no hanging request keeps one of the browser's few connections. */
function answered<T>(send: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ANSWER_MS);
    return send(controller.signal)
        .catch((error: unknown) => {
            throw controller.signal.aborted ? new NoAnswer(`No answer within ${ANSWER_MS} ms`, { cause: error }) : error;
        })
        .finally(() => clearTimeout(timer));
}

// Which request of a session's ingredients its cached list goes by, counted in the order they were made: answers can
// overtake each other, and SWR takes whatever is put into its cache for newer than a refetch still under way.
let asked = 0;
const shown = new Map<string, number>();
let everyShown = 0;

/**
 * A session's ingredients as they are now, which its cached list then shows unless it has newer ones; unlike `report`,
 * rejects when no answer comes, with `NoAnswer` after `ANSWER_MS`.
 */
export async function latestIngredients(sessionKey: string): Promise<IngredientForUserDto[]> {
    asked += 1;
    const request = asked;
    const key = getListIngredientsKey({ session_key: sessionKey });
    const [url, params] = key;
    // Not `listIngredients`: orval's functions take no signal.
    const ingredients = await answered((signal) => orvalMutator<IngredientForUserDto[]>({ url, method: "GET", params, signal }));
    if (request > Math.max(shown.get(sessionKey) ?? 0, everyShown)) {
        shown.set(sessionKey, request);
        await mutate(key, ingredients, { revalidate: false });
    }
    return ingredients;
}

/** Empties the cache for whoever signs in next, which no answer still under way fills again. */
export function forgetResponses(): void {
    asked += 1;
    everyShown = asked;
    void mutate(() => true, undefined, { revalidate: false });
}

function refetches(change: Change): Promise<unknown>[] {
    switch (change.type) {
        case "panRolled": {
            const { sessionKey, outcome } = change;
            return [
                ...newPans([outcome.pan], sessionKey),
                swr(getGetAvailableCountsKey({ session_key: sessionKey })),
                // A first pan makes the roller a member, who sees the session's join code from then on.
                ...theSession(sessionKey),
                // Claiming the golden pan changes the event that promised it.
                ...(outcome.events.length > 0 || outcome.pan.highlights.includes("golden_pan") ? [swr(getListEventsKey({ session_key: sessionKey }))] : []),
                ...(outcome.events.some((event) => event.event_type === EventType.ingredient_of_the_hour)
                    ? [swr(getGetIngredientOfTheHourKey({ session_key: sessionKey }))]
                    : []),
            ];
        }
        case "roundRolled":
            return [
                ...newPans(change.round.pans, change.sessionKey),
                swr(getListEventsKey({ session_key: change.sessionKey })),
                swr(getGetIngredientOfTheHourKey({ session_key: change.sessionKey })),
            ];
        case "panServed":
            return newPans([change.pan], change.sessionKey);
        case "bingoChanged":
            return [swr(getGetBingoKey({ session_key: change.sessionKey }))];
        case "bingoWon":
            return [
                swr(getGetBingoKey({ session_key: change.sessionKey })),
                swr(getListEventsKey({ session_key: change.sessionKey })),
                byPath(getGetStatsKey()[0]),
            ];
        case "guestSeated":
            return [sessionFigures(), swr(getListSeatedGuestsKey(change.sessionId)), swr(getListSessionMembersKey(change.sessionId))];
        case "panRated": {
            const people = new Set([change.pan.user_id, ...(change.raterId === null ? [] : [change.raterId])]);
            return [
                panLists(),
                swr(getListAchievementsKey()),
                swr(getListCardFramesKey()),
                sessionFigures(),
                ...[...people].flatMap((id) => [swr(getGetUserProfileKey(id)), swr(getGetUserStatsKey(id))]),
            ];
        }
        case "panDeleted":
            // Not the pan pages: refetching one would skip the pan that moves up into it. The mounted lists drop it themselves.
            return [
                byPath(getGetPanFilterOptionsKey({ session_key: "" })[0]),
                swr(getListAchievementsKey()),
                sessionFigures(),
                swr(getGetUserProfileKey(change.pan.user_id)),
                swr(getGetUserStatsKey(change.pan.user_id)),
            ];
        case "panPhotoChanged":
            return [panLists(), sessionFigures()];
        case "profileChanged":
            return [
                panLists(),
                swr(getGetUserProfileKey(change.userId)),
                swr(getGetProfilePictureHistoryKey(change.userId)),
            ];
        case "dietChanged":
            asked += 1;
            everyShown = asked;
            return [
                byPath(
                    getListIngredientsKey()[0],
                    getGetAvailableCountsKey({ session_key: "" })[0],
                    getGetIngredientOfTheHourKey({ session_key: "" })[0],
                ),
            ];
        case "leftOutChanged":
            return [
                swr(getListIngredientsKey({ session_key: change.sessionKey })),
                swr(getGetAvailableCountsKey({ session_key: change.sessionKey })),
                swr(getGetIngredientOfTheHourKey({ session_key: change.sessionKey })),
            ];
        case "candidatePictureChosen":
            return [swr(getGetProfilePictureHistoryKey(change.userId))];
        case "catalogChanged":
            asked += 1;
            shown.set(change.sessionKey, asked);
            return [
                swr(getListIngredientsKey({ session_key: change.sessionKey })),
                swr(getGetAvailableCountsKey({ session_key: change.sessionKey })),
                // A card shows what ran out.
                swr(getGetBingoKey({ session_key: change.sessionKey })),
            ];
        case "preparationTypesChanged":
            return [swr(getListPreparationTypesKey({ session_key: change.sessionKey }))];
        case "eventConfigsChanged":
            // A golden pan or a cheese strike switched off is over.
            return [
                swr(getListEventConfigsKey({ session_key: change.sessionKey })),
                swr(getListEventsKey({ session_key: change.sessionKey })),
            ];
        case "partyEventConfigsChanged":
            return [byPath(getListEventConfigsKey()[0], getListPartyEventConfigsKey({ party_id: 0 })[0])];
        case "eventDismissed":
            return [swr(getListEventsKey({ session_key: change.sessionKey }))];
        case "sessionOpened":
            return [byPath(getListSessionsKey()[0])];
        case "sessionRenamed":
            return theSession(change.sessionKey);
        case "coHostsChanged":
            return [swr(getListSessionMembersKey(change.sessionId)), ...theSession(change.sessionKey), panLists()];
        case "sessionChangedElsewhere":
            // Whoever manages the session may remove its pans' photos.
            return [byPath(getListSessionsKey()[0]), panLists()];
        case "sessionClosed":
            return [...theSession(change.sessionKey), sessionFigures()];
        case "partyChanged":
            return [
                ...change.sessionKeys.map((sessionKey) => swr(getGetSessionByKeyKey({ session_key: sessionKey }))),
                byPath(getListSessionsKey()[0]),
                sessionFigures(),
            ];
        case "displaysChanged":
            return [swr(getListDisplaysKey({ session_key: change.sessionKey }))];
        case "cheerSent":
            return [byPath(getGetStatsKey()[0])];
        case "accountClaimed":
            return [swr(getGetImageGenerationKey())];
    }
}

function swr(key: readonly unknown[]): Promise<unknown> {
    return mutate(key);
}

/** Every cached response of the endpoints at `paths`, whatever their parameters. */
function byPath(...paths: unknown[]): Promise<unknown> {
    return mutate((key) => Array.isArray(key) && paths.includes(key[0]));
}

/** Every page of every pan list, and the filter options of every session's pans. */
function panLists(): Promise<unknown> {
    return byPath(getListPansKey()[0], getGetPanFilterOptionsKey({ session_key: "" })[0]);
}

/** What pans just rolled add to: the lists, the session's figures and bingo game, and what their authors have earned. */
function newPans(pans: PanDto[], sessionKey: string): Promise<unknown>[] {
    return [
        panLists(),
        ...pans.flatMap(({ user_id }) => [swr(getGetUserProfileKey(user_id)), swr(getGetUserStatsKey(user_id))]),
        swr(getListAchievementsKey()),
        // A level or an achievement unlocks frame options.
        swr(getListCardFramesKey()),
        sessionFigures(),
        swr(getGetBingoKey({ session_key: sessionKey })),
    ];
}

/** The session as the signed-in user sees it, alone and in every session list. */
function theSession(sessionKey: string): Promise<unknown>[] {
    return [swr(getGetSessionByKeyKey({ session_key: sessionKey })), byPath(getListSessionsKey()[0])];
}

/** The dashboard's statistics and every session's recap. */
function sessionFigures(): Promise<unknown> {
    return byPath(getGetStatsKey()[0], getGetSessionRecapKey({ session_key: "" })[0], getGetMyRecapKey({ session_key: "" })[0]);
}
