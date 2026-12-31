import type { EventDto } from "../../api/generated/model";
import { sessionEvent, tradeData } from "../../lib/api/__fixtures__/sessionEvents";
import { eventIcon, eventMessage, eventOutcome, isAnnouncedOnce, isNoticed, noticeMessage, tradedPanOf } from "./eventKinds";

const t = (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key);

const hour = sessionEvent("ingredient_of_the_hour", { ingredient_id: 3, ingredient_name: "Leek" });
const promised = sessionEvent("golden_pan", { user_id: 1, user_name: "Ada" });
const claimed = sessionEvent("golden_pan", { user_id: 1, user_name: "Ada", claimed_by_user_name: "Ben" });
const strike = sessionEvent("cheese_strike", { minutes: 15 });
const round = sessionEvent("round", { round_id: "round", user_name: "Ada", count: 2, pans: [{ user_id: 7, pan_id: 70 }, { user_id: 8, pan_id: 80 }] });
const bingo = sessionEvent("bingo", { winners: [{ user_id: 1, user_name: "Ada" }, { user_id: 2, user_name: "Ben" }], pans: 9, game: "game" });
const twins = sessionEvent("twin_pan", {
    pan1_id: 1, pan1_user_name: "Ada", pan1_session_name: "Kitchen", pan2_id: 2, pan2_user_name: "Ben", pan2_session_name: "Garden",
    time_window_minutes: 15,
});

describe("the announcement", () => {
    it.each<[string, EventDto, string]>([
        ["a pan swap", sessionEvent("pan_swap", tradeData()), 'events.types.pan_swap.message {"first":"Ada","second":"Ben","count":10}'],
        ["a sauce roulette", sessionEvent("sauce_roulette", tradeData()), 'events.types.sauce_roulette.message {"first":"Ada","second":"Ben"}'],
        [
            "twin pans", twins,
            'events.types.twin_pan.message {"first":"Ada","firstPlace":"Kitchen","second":"Ben","secondPlace":"Garden","count":15}',
        ],
        ["an ingredient of the hour", hour, 'events.types.ingredient_of_the_hour.message {"ingredient":"Leek"}'],
        ["a golden pan", promised, 'events.types.golden_pan.message {"name":"Ada"}'],
        ["a cheese strike", strike, 'events.types.cheese_strike.message {"count":15}'],
        ["a round", round, 'events.round.message {"name":"Ada","count":2}'],
        [
            "a greeting from another table", sessionEvent("cheer", { greeting: "enjoy_your_meal", user_name: "Ada", session_name: "Kitchen" }),
            'events.cheer.message {"name":"Ada","place":"Kitchen","greeting":"events.cheer.greetings.enjoy_your_meal"}',
        ],
        ["a bingo", bingo, 'events.bingo.message {"names":["Ada","Ben"],"pan":9}'],
    ])("of %s is in the UI's words", (_, event, message) => {
        expect(eventMessage(event, t)).toBe(message);
    });

    it("of a trade names the pans it is about, if the event names both", () => {
        const roulette = (pan2_name?: string | null) =>
            eventMessage(sessionEvent("sauce_roulette", tradeData({ pan1_name: "Crispy", pan2_name })), t);

        expect(roulette("Bold")).toBe(
            'events.types.sauce_roulette.message {"first":"Ada","second":"Ben"} events.tradedPans {"first":"Crispy","second":"Bold"}',
        );
        for (const name of [null, undefined]) {
            expect(roulette(name)).toBe('events.types.sauce_roulette.message {"first":"Ada","second":"Ben"}');
        }
    });

    it("is a generic one for a type nobody knows any more and for data the backend couldn't read", () => {
        const unreadable = [
            sessionEvent("unknown", null), sessionEvent("pan_swap", null), sessionEvent("golden_pan", null), sessionEvent("round", null),
            sessionEvent("bingo", null),
        ];

        for (const event of unreadable) {
            expect([eventMessage(event, t), eventOutcome(event, t), noticeMessage(event, t)]).toEqual(Array(3).fill("events.unknown.message"));
        }
    });

    it("is the generic one for a type that came with an update since the page was opened", () => {
        const newer = { ...promised, event_type: "from_an_update" } as unknown as EventDto;

        expect([eventMessage(newer, t), eventOutcome(newer, t), noticeMessage(newer, t, 1)]).toEqual(Array(3).fill("events.unknown.message"));
        expect([eventIcon(newer) !== undefined, isAnnouncedOnce(newer), isNoticed(newer), tradedPanOf(newer, 1)]).toEqual([true, false, true, undefined]);
    });

    it("reads in German and English through the real translations, plural and all", async () => {
        const { default: i18n } = await import("../../i18n");

        expect(eventMessage(sessionEvent("pan_swap", tradeData()), i18n.getFixedT("de"))).toBe(
            "Tauscht eure Pfannen! Ada und Ben haben innerhalb von 10 Minuten je eine Pfanne gezogen.",
        );
        expect(eventMessage(sessionEvent("pan_swap", tradeData({ time_window_minutes: 1 })), i18n.getFixedT("en"))).toBe(
            "Swap your pans! Ada and Ben rolled pans within 1 minute of each other.",
        );
        expect(eventMessage(bingo, i18n.getFixedT("de"))).toBe("Bingo für Ada und Ben! Volle Reihe mit Pfanne 9.");
        expect(eventMessage(bingo, i18n.getFixedT("en"))).toBe("Bingo for Ada and Ben! Full line with pan 9.");
        expect(eventMessage(hour, i18n.getFixedT("de"))).toBe("Neue Zutat der Stunde: Leek. Bonus-XP für jede Pfanne damit!");
    });
});

describe("an allergen somebody added", () => {
    const data = { ingredient_name: "Aioli", allergens: ["egg", "nuts"], pan_name: "Crispy" };

    it("tells whoever has it in their pan what, where and what to do", () => {
        expect(eventMessage(sessionEvent("allergen_added", data), t)).toBe(
            'events.allergenAdded.yours {"ingredient":"Aioli","allergens":"tags.egg, tags.nuts","pan":"Crispy"}',
        );
    });

    it("names whose pan it is to whoever runs the session", () => {
        expect(eventMessage(sessionEvent("allergen_added", { ...data, eater_name: "Oma" }), t)).toBe(
            'events.allergenAdded.theirs {"ingredient":"Aioli","allergens":"tags.egg, tags.nuts","pan":"Crispy","name":"Oma"}',
        );
    });

    it("warns even if it can't say of what", () => {
        for (const unclear of [null, { ...data, ingredient_name: null }, { ...data, pan_name: null }, { ...data, allergens: ["rain"] }]) {
            expect(eventMessage(sessionEvent("allergen_added", unclear), t)).toBe("events.allergenAdded.unknown");
        }
    });
});

describe("the list of what happened", () => {
    it("tells a trade as something past, which calls nobody to swap", () => {
        const names = { pan1_name: "Crispy", pan2_name: "Bold" };

        expect(eventOutcome(sessionEvent("pan_swap", tradeData(names)), t)).toBe('events.traded.pan_swap {"first":"Ada","second":"Ben"}');
        expect(eventOutcome(sessionEvent("sauce_roulette", tradeData(names)), t)).toBe(
            'events.traded.sauce_roulette {"first":"Ada","second":"Ben"}',
        );
    });

    it("tells who got a golden pan, whose announcement keeps its promise as it was", () => {
        const promise = 'events.types.golden_pan.message {"name":"Ada"}';

        expect([eventMessage(promised, t), eventOutcome(promised, t)]).toEqual([promise, promise]);
        expect([eventMessage(claimed, t), eventOutcome(claimed, t)]).toEqual([promise, 'events.goldenPanClaimed {"finder":"Ada","name":"Ben"}']);
    });

    it("tells of anything else as it was announced", () => {
        expect(eventOutcome(strike, t)).toBe(eventMessage(strike, t));
    });
});

describe("the notice", () => {
    it("tells whoever was in a round that their pan is there, and of anything else as it was announced", () => {
        expect(noticeMessage(round, t)).toBe('events.round.ready {"name":"Ada"}');
        expect(noticeMessage(twins, t)).toBe(eventMessage(twins, t));
    });

    it("speaks to whoever an event is about, and of them to the others", () => {
        const said = (event: EventDto) => [1, 2, 3].map((userId) => noticeMessage(event, t, userId));
        const swap = sessionEvent("pan_swap", tradeData({ pan1_name: "Crispy", pan2_name: "Bold" }));
        const roulette = sessionEvent("sauce_roulette", tradeData());
        const known = sessionEvent("twin_pan", { ...twins.data!, pan1_user_id: 1, pan2_user_id: 2 });
        const rolled = sessionEvent("round", { ...round.data!, user_id: 1 });

        expect(said(swap)).toEqual([
            'events.yours.pan_swap {"name":"Ben","count":10} events.tradedPans {"first":"Crispy","second":"Bold"}',
            'events.yours.pan_swap {"name":"Ada","count":10} events.tradedPans {"first":"Bold","second":"Crispy"}',
            eventMessage(swap, t),
        ]);
        expect(said(roulette)).toEqual([
            'events.yours.sauce_roulette {"name":"Ben"}', 'events.yours.sauce_roulette {"name":"Ada"}', eventMessage(roulette, t),
        ]);
        expect(said(known)).toEqual([
            'events.yours.twin_pan {"name":"Ben","place":"Garden","count":15}',
            'events.yours.twin_pan {"name":"Ada","place":"Kitchen","count":15}',
            eventMessage(known, t),
        ]);
        expect(said(bingo)).toEqual([
            'events.yours.bingoShared {"pan":9,"names":["Ben"]}', 'events.yours.bingoShared {"pan":9,"names":["Ada"]}', eventMessage(bingo, t),
        ]);
        const alone = sessionEvent("bingo", { winners: [{ user_id: 1, user_name: "Ada" }], pans: 9, game: "game" });
        expect(noticeMessage(alone, t, 1)).toBe('events.yours.bingo {"pan":9}');
        expect(said(promised)).toEqual(["events.yours.golden_pan", eventMessage(promised, t), eventMessage(promised, t)]);
        expect(said(rolled)).toEqual(["events.yours.round", 'events.round.ready {"name":"Ada"}', 'events.round.ready {"name":"Ada"}']);
    });

    it("speaks of everybody where old events don't say who they are, and of whoever rolled both twins", () => {
        const both = sessionEvent("twin_pan", { ...twins.data!, pan1_user_id: 1, pan2_user_id: 1 });

        expect([twins, both].map((event) => noticeMessage(event, t, 1))).toEqual(Array(2).fill(eventMessage(twins, t)));
        expect(noticeMessage(round, t, 1)).toBe('events.round.ready {"name":"Ada"}');
    });

    it("leaves out what a toast, a card or a notice of its own shows, and a golden pan somebody got", () => {
        const warning = sessionEvent("allergen_added", null);

        expect([twins, promised, round, bingo, sessionEvent("unknown", null)].map(isNoticed)).toEqual(Array(5).fill(true));
        expect([hour, claimed, strike, warning].map(isNoticed)).toEqual(Array(4).fill(false));
        expect([hour, claimed, strike, warning].map(isAnnouncedOnce)).toEqual([true, false, false, false]);
    });
});

it("knows the pan each of the two gives in a trade, and none in anything else", () => {
    const swap = sessionEvent("pan_swap", tradeData({ pan1_id: 70, pan1_user_id: 7, pan2_id: 80, pan2_user_id: 8 }));

    expect([7, 8, 9, undefined].map((userId) => tradedPanOf(swap, userId))).toEqual([70, 80, undefined, undefined]);
    expect([tradedPanOf(sessionEvent("pan_swap", null), 7), tradedPanOf(round, 7)]).toEqual([undefined, undefined]);
});
