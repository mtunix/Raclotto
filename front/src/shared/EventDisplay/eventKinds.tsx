import type { ReactNode } from "react";
import {
    BellOutlined, CopyOutlined, CrownOutlined, FireOutlined, NotificationOutlined, RetweetOutlined, StopOutlined, SwapOutlined, TeamOutlined, ThunderboltOutlined,
    WarningOutlined,
} from "@ant-design/icons";
import type { AllergenAddedData, BingoData, EventDto, PanSwapData, SauceRouletteData } from "../../api/generated/model";
import { isAllergen } from "../../model/diet";
import { displayName } from "../displayName";
import { BingoIcon } from "../icons/DomainIcons";

type Translate = (key: string, options?: Record<string, unknown>) => string;

type Say<Data> = (data: Data, t: Translate) => string;

type EventKind<Data> = {
    icon: ReactNode;
    /**
     * Where a phone shows it. "notice": above the page until it is dismissed. "toast": announced once, since a card shows it
     * for as long as it lasts. "apart": in a notice of its own, which no other event waits behind.
     */
    shown: "notice" | "toast" | "apart";
    announcement: Say<Data>;
    /** What the notice says, if not the announcement. */
    notice?: Say<Data>;
    /** What it says to somebody it is about, in the second person; undefined to anyone else. */
    yours?: (data: Data, t: Translate, userId: number) => string | undefined;
    /** What became of it, for the list of what happened, if not the announcement; undefined while nothing did. */
    outcome?: (data: Data, t: Translate) => string | undefined;
    /** Its text if the backend couldn't read what it stored, if not the generic one. */
    unreadable?: string;
    /** Whether nothing is left to announce. */
    settled?: (data: Data) => boolean;
    /** For a trade: the pan the user gives, undefined if they aren't in it. */
    gives?: (data: Data, userId: number) => number | undefined;
};

type EventType = EventDto["event_type"];
type EventOf<Type extends EventType> = Extract<EventDto, { event_type: Type }>;

type TradeData = PanSwapData | SauceRouletteData;

/** The announcement of a trade with the pans it is about, as somebody may have two in front of them. */
function withPans(announcement: string, { pan1_name: first, pan2_name: second }: TradeData, t: Translate): string {
    return first && second ? `${announcement} ${t("events.tradedPans", { first, second })}` : announcement;
}

/** The user's side of an event between two and the other's; undefined if they aren't in it, or are both. */
function sidesOf<Side>({ pan1_user_id, pan2_user_id }: { pan1_user_id?: number; pan2_user_id?: number }, userId: number, first: Side, second: Side) {
    if (pan1_user_id === pan2_user_id) return undefined;
    if (pan1_user_id === userId) return { own: first, other: second };
    return pan2_user_id === userId ? { own: second, other: first } : undefined;
}

/** What a trade says to one of the two: with whom, and both pans, their own first. */
function yourTrade(data: TradeData, userId: number, t: Translate, say: (name: string) => string): string | undefined {
    const sides = sidesOf(data, userId, { name: data.pan1_user_name, pan: data.pan1_name }, { name: data.pan2_user_name, pan: data.pan2_name });
    return sides && withPans(say(sides.other.name), { ...data, pan1_name: sides.own.pan, pan2_name: sides.other.pan }, t);
}

const givenPan = (data: TradeData, userId: number): number | undefined => {
    if (data.pan1_user_id === userId) return data.pan1_id;
    return data.pan2_user_id === userId ? data.pan2_id : undefined;
};

function allergenWarning({ ingredient_name: ingredient, allergens: added, pan_name: pan, eater_name: name }: AllergenAddedData, t: Translate): string {
    const allergens = added.filter(isAllergen);
    if (ingredient === null || pan === null || allergens.length === 0) return t("events.allergenAdded.unknown");
    const values = { ingredient, allergens: allergens.map((allergen) => t(`tags.${allergen}`)).join(", "), pan };
    return name === undefined ? t("events.allergenAdded.yours", values) : t("events.allergenAdded.theirs", { ...values, name });
}

/** To one of the winners, with whom they share it. */
function yourBingo({ winners, pans }: BingoData, t: Translate, userId: number): string | undefined {
    if (!winners.some(({ user_id }) => user_id === userId)) return undefined;
    const others = winners.filter(({ user_id }) => user_id !== userId).map(({ user_name }) => user_name);
    return others.length === 0 ? t("events.yours.bingo", { pan: pans }) : t("events.yours.bingoShared", { pan: pans, names: others });
}

/** Everything the UI decides by an event's type: a type without an entry, or one that reads what its data lacks, doesn't compile. */
const KINDS: { [Type in EventType]: EventKind<NonNullable<EventOf<Type>["data"]>> } = {
    pan_swap: {
        icon: <SwapOutlined />,
        shown: "notice",
        announcement: (data, t) => {
            const { pan1_user_name: first, pan2_user_name: second, time_window_minutes: count } = data;
            return withPans(t("events.types.pan_swap.message", { first, second, count }), data, t);
        },
        // The announcement calls for a swap, which may be over or no longer allowed.
        outcome: ({ pan1_user_name: first, pan2_user_name: second }, t) => t("events.traded.pan_swap", { first, second }),
        yours: (data, t, userId) =>
            yourTrade(data, userId, t, (name) => t("events.yours.pan_swap", { name, count: data.time_window_minutes })),
        gives: givenPan,
    },
    sauce_roulette: {
        icon: <RetweetOutlined />,
        shown: "notice",
        announcement: (data, t) => {
            const { pan1_user_name: first, pan2_user_name: second } = data;
            return withPans(t("events.types.sauce_roulette.message", { first, second }), data, t);
        },
        outcome: ({ pan1_user_name: first, pan2_user_name: second }, t) => t("events.traded.sauce_roulette", { first, second }),
        yours: (data, t, userId) => yourTrade(data, userId, t, (name) => t("events.yours.sauce_roulette", { name })),
        gives: givenPan,
    },
    twin_pan: {
        icon: <CopyOutlined />,
        shown: "notice",
        announcement: (data, t) =>
            t("events.types.twin_pan.message", {
                first: data.pan1_user_name,
                firstPlace: data.pan1_session_name,
                second: data.pan2_user_name,
                secondPlace: data.pan2_session_name,
                count: data.time_window_minutes,
            }),
        yours: (data, t, userId) => {
            const sides = sidesOf(
                data, userId, { name: data.pan1_user_name, place: data.pan1_session_name }, { name: data.pan2_user_name, place: data.pan2_session_name },
            );
            return sides && t("events.yours.twin_pan", { ...sides.other, count: data.time_window_minutes });
        },
    },
    ingredient_of_the_hour: {
        icon: <FireOutlined />,
        shown: "toast",
        announcement: ({ ingredient_name: name }, t) => t("events.types.ingredient_of_the_hour.message", { ingredient: displayName(name, t) }),
    },
    golden_pan: {
        icon: <CrownOutlined />,
        shown: "notice",
        announcement: ({ user_name: name }, t) => t("events.types.golden_pan.message", { name }),
        outcome: ({ user_name: finder, claimed_by_user_name: name }, t) =>
            name === undefined ? undefined : t("events.goldenPanClaimed", { finder, name }),
        yours: ({ user_id: finder }, t, userId) => (finder === userId ? t("events.yours.golden_pan") : undefined),
        settled: ({ claimed_by_user_name: name }) => name !== undefined,
    },
    cheese_strike: {
        icon: <StopOutlined />,
        shown: "apart",
        announcement: ({ minutes: count }, t) => t("events.types.cheese_strike.message", { count }),
    },
    round: {
        icon: <TeamOutlined />,
        shown: "notice",
        announcement: ({ user_name: name, count }, t) => t("events.round.message", { name, count }),
        // Only whoever got a pan in it is shown the notice.
        notice: ({ user_name: name }, t) => t("events.round.ready", { name }),
        yours: ({ user_id: host }, t, userId) => (host === userId ? t("events.yours.round") : undefined),
    },
    bingo: {
        icon: <BingoIcon />,
        shown: "notice",
        announcement: ({ winners, pans }, t) =>
            t("events.bingo.message", { names: winners.map(({ user_name }) => user_name), pan: pans }),
        yours: yourBingo,
    },
    cheer: {
        icon: <NotificationOutlined />,
        shown: "apart",
        announcement: ({ greeting, user_name: name, session_name: place }, t) =>
            t("events.cheer.message", { name, place, greeting: t(`events.cheer.greetings.${greeting}`) }),
    },
    allergen_added: {
        icon: <WarningOutlined />,
        shown: "apart",
        announcement: allergenWarning,
        // Of what it can't say, but whoever reads it has to look at their packages all the same.
        unreadable: "events.allergenAdded.unknown",
    },
    unknown: { icon: <BellOutlined />, shown: "notice", announcement: (_, t) => t("events.unknown.message") },
};

type AnyData = NonNullable<EventDto["data"]>;

/** A page left open since before an update, as a TV's is, may be told of a type that only the newer one knows. */
const kindOfType = (type: EventDto["event_type"]) => (type in KINDS ? KINDS[type] : KINDS.unknown);

/** The event's entry with the data it is for, which the compiler can't tell belong together; null if there is no data to read. */
function kindOf({ event_type, data }: EventDto): { kind: EventKind<AnyData>; data: AnyData | null } {
    return { kind: kindOfType(event_type) as EventKind<AnyData>, data };
}

/** The event's announcement in the UI's language, from its type and data; without data it can read, a generic one. */
export function eventMessage(event: EventDto, t: Translate): string {
    const { kind, data } = kindOf(event);
    return data === null ? t(kind.unreadable ?? "events.unknown.message") : kind.announcement(data, t);
}

/** What became of the event, for the list of what happened: who got a golden pan, between whom a trade was, else its announcement. */
export function eventOutcome(event: EventDto, t: Translate): string {
    const { kind, data } = kindOf(event);
    return (data !== null && kind.outcome?.(data, t)) || eventMessage(event, t);
}

/**
 * What the notice says to the user: in the second person if the event is about them, to whoever got a pan in a round that
 * it is there; else the announcement. Without a user it speaks of everybody in the third.
 */
export function noticeMessage(event: EventDto, t: Translate, userId?: number): string {
    const { kind, data } = kindOf(event);
    if (data === null) return eventMessage(event, t);
    return (userId !== undefined && kind.yours?.(data, t, userId)) || kind.notice?.(data, t) || kind.announcement(data, t);
}

export const eventIcon = ({ event_type }: EventDto): ReactNode => kindOfType(event_type).icon;

/** The dashboard's icon for it: only the ingredient of the hour has one of its own there. */
export const feedIcon = ({ event_type }: EventDto): ReactNode =>
    event_type === "ingredient_of_the_hour" ? KINDS[event_type].icon : <ThunderboltOutlined />;

/** Whether a card shows the event for as long as it lasts: announced once as a toast, not kept in the notice. */
export const isAnnouncedOnce = ({ event_type }: EventDto): boolean => kindOfType(event_type).shown === "toast";

/** Whether the notice shows the event: not if a toast, a card or a notice of its own does, nor once nothing is left to announce. */
export function isNoticed(event: EventDto): boolean {
    const { kind, data } = kindOf(event);
    return kind.shown === "notice" && !(data !== null && kind.settled?.(data));
}

/** The pan the user gives in a trade; undefined if they aren't in it, and for any other event. */
export function tradedPanOf(event: EventDto, userId: number | undefined): number | undefined {
    const { kind, data } = kindOf(event);
    return userId === undefined || data === null ? undefined : kind.gives?.(data, userId);
}
