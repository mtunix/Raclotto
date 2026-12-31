import { useState } from "react";
import useSWR from "swr";
import { useTranslation } from "react-i18next";
import { findRound, rollRound } from "../../api/generated/endpoints/pans/pans";
import { seatGuest, useListSeatedGuests } from "../../api/generated/endpoints/sessions/sessions";
import { useGetStats } from "../../api/generated/endpoints/stats/stats";
import { ApiErrorCode, type RollPanBody, type RoundDto, type SeatGuestBody, type SessionDto, type UserSummaryDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";
import { failedCode } from "../../lib/api/failedRequest";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { findUnanswered, keepUnanswered, type Unanswered } from "../../lib/api/unanswered";
import { useChange } from "../../lib/api/useChange";

/*
 * A round: whoever manages the session rolls a pan for each member they tick. Everyone is ticked until unticked,
 * so somebody who left early is unticked once per session and device, and a newcomer is in by default.
 */

const storageKey = (sessionKey: string) => `round-unticked-${sessionKey}`;

function savedUnticked(sessionKey: string): number[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(sessionKey)) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id) => typeof id === "number") : [];
  } catch {
    return [];
  }
}

function saveUnticked(sessionKey: string, unticked: number[]) {
  try {
    localStorage.setItem(storageKey(sessionKey), JSON.stringify(unticked));
  } catch {
    // Storage can be unavailable (private windows); the ticks then last as long as the view.
  }
}

export interface RoundMembers {
  /** Everyone at the table by name; undefined until known. */
  people: UserSummaryDto[] | undefined;
  /** The ids of those without a phone, whose diet the manager may state anew. */
  seated: number[];
  /** The ids of those the round is for. */
  ticked: number[];
  tick: (userId: number, on: boolean) => void;
}

/** Who a round of the session is for; newcomers show up within ten seconds. */
export function useRoundMembers({ id, key: sessionKey }: SessionDto): RoundMembers {
  const swr = { onErrorRetry, refreshInterval: 10_000 };
  const { data: stats } = useGetStats({ session_key: sessionKey }, { swr });
  const { data: guests = [] } = useListSeatedGuests(id, { swr });
  const [unticked, setUnticked] = useState(() => savedUnticked(sessionKey));
  const people = stats?.standings
    .map(({ user }) => user)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const tick = (userId: number, on: boolean) => {
    const others = unticked.filter((other) => other !== userId);
    const next = on ? others : [...others, userId];
    setUnticked(next);
    saveUnticked(sessionKey, next);
  };

  return {
    people,
    seated: guests.map((guest) => guest.id),
    ticked: (people ?? []).map((person) => person.id).filter((person) => !unticked.includes(person)),
    tick,
  };
}

/** A round asked for whose answer hasn't come: asked for again with its id, it is rolled at most once. */
interface Asked extends Unanswered {
  userIds: number[];
  options: RollPanBody;
}

// The evening: whoever asks again for a round that was rolled is told so, and can roll another.
const MEANT_FOR_MS = 12 * 60 * 60_000;

const isSame = (asked: Asked, userIds: number[], options: RollPanBody) =>
  JSON.stringify(asked.options) === JSON.stringify(options) &&
  asked.userIds.length === userIds.length &&
  asked.userIds.every((id) => userIds.includes(id));

/** One for all rounds of a session, the last one asked for: another has to find it to ask what became of it. */
const question = (sessionKey: string) => ["round", sessionKey];

function unanswered(sessionKey: string): Asked | undefined {
  const kept = findUnanswered(question(sessionKey));
  const about = kept?.about as Partial<Asked> | null | undefined;
  if (!kept || !Array.isArray(about?.userIds)) return undefined;
  return { ...kept, userIds: about.userIds, options: about.options ?? {} };
}

function ask(sessionKey: string, userIds: number[], options: RollPanBody): Asked {
  return { ...keepUnanswered(question(sessionKey), MEANT_FOR_MS, { userIds, options }), userIds, options };
}

/** What the last round came to, with those rolled for afterwards one by one. */
export interface RoundOutcome extends RoundDto {
  /** Its answer got lost, so `pans` and `skipped` don't say what it came to. */
  alreadyRolled: boolean;
}

export interface TableRound {
  outcome: RoundOutcome | null;
  /** Who another round got a pan whose answer got lost, found out instead of rolling the one just asked for. */
  earlier: number[] | null;
  /** Whether nobody asked for could get a pan before somebody checks ingredients for allergens. */
  awaitsCheck: boolean;
  pending: boolean;
  roll: (userIds: number[], options: RollPanBody) => void;
  /** Rolls for one the round had nothing for, and adds to its outcome. */
  rollFor: (userId: number, options: RollPanBody) => void;
  /** Takes back that ingredients await a check, once somebody went through them. */
  reviewed: () => void;
  /** Puts the outcome away, for another round. */
  clear: () => void;
}

type Shown = Pick<TableRound, "outcome" | "earlier" | "awaitsCheck">;
const NOTHING_SHOWN: Shown = { outcome: null, earlier: null, awaitsCheck: false };

/** Rolling a round. Its outcome stays until put away, also while whoever rolled checks ingredients on another page. */
export function useTableRound(sessionKey: string): TableRound {
  const { t } = useTranslation();
  const { pending, run } = useChange();
  // In the cache, which outlives the page and goes at sign-out; nothing fetches it.
  const { data: shown = NOTHING_SHOWN, mutate } = useSWR<Shown>(["round-outcome", sessionKey], null);
  const show = (next: Shown) => void mutate(next, { revalidate: false });

  const rollNow = (asked: Asked, before: RoundOutcome | null) => {
    const { id, userIds, options, hold, forget } = asked;
    hold();
    const add = (round: RoundDto, alreadyRolled: boolean) => {
      forget();
      const outcome = {
        pans: [...(before?.pans ?? []), ...round.pans],
        skipped: [...(before?.skipped ?? []).filter(({ user }) => !userIds.includes(user.id)), ...round.skipped],
        alreadyRolled,
      };
      show({ ...NOTHING_SHOWN, outcome });
      void report({ type: "roundRolled", sessionKey, round });
    };
    return rollRound({ ...options, round_id: id, user_ids: userIds }, { session_key: sessionKey }).then(
      (round) => add(round, false),
      (error: unknown) => {
        const code = failedCode(error);
        if (code === ApiErrorCode.round_already_rolled) {
          add({ pans: [], skipped: [] }, true);
          return;
        }
        // Refused, so nothing was rolled.
        if (code !== undefined) forget();
        if (code === ApiErrorCode.round_unchecked) show({ ...NOTHING_SHOWN, outcome: before, awaitsCheck: true });
        throw error;
      },
    );
  };

  const send = (userIds: number[], options: RollPanBody, before: RoundOutcome | null) => {
    show({ ...NOTHING_SHOWN, outcome: before });
    const roll = (): Promise<void> => {
      const kept = unanswered(sessionKey);
      if (kept === undefined) return rollNow(ask(sessionKey, userIds, options), before);
      if (isSame(kept, userIds, options)) return rollNow(kept, before);
      // Another round: rolled without asking, it could get somebody a second pan.
      return findRound({ session_key: sessionKey, round_id: kept.id }).then((earlier) => {
        kept.forget();
        // By then there may be one that another tab asked for.
        if (!earlier.rolled) return roll();
        const skipped = before?.skipped.filter(({ user }) => !earlier.user_ids.includes(user.id)) ?? [];
        show({ ...NOTHING_SHOWN, outcome: before && { ...before, skipped }, earlier: earlier.user_ids });
        void report({ type: "roundRolled", sessionKey, round: { pans: [], skipped: [] } });
      });
    };
    void run(roll, { failed: t("round.failed") });
  };

  return {
    ...shown,
    pending,
    roll: (userIds, options) => send(userIds, options, null),
    rollFor: (userId, options) => send([userId], options, shown.outcome),
    reviewed: () => show({ ...shown, awaitsCheck: false }),
    clear: () => show(NOTHING_SHOWN),
  };
}

/**
 * Adds somebody without a phone to the session, or states the diet of one of them anew; resolves once the list of
 * members shows them. "known": somebody of this name was seated before, and `same_person` has to say it is them.
 */
export async function seat(session: SessionDto, guest: SeatGuestBody): Promise<"seated" | "known"> {
  const seated = { type: "guestSeated", sessionId: session.id } as const;
  return seatGuest(session.id, guest).then(
    () => report(seated).then(() => "seated" as const),
    (error: unknown) => {
      const code = failedCode(error);
      if (code === ApiErrorCode.guest_known) return "known";
      // Without an answer they may be at the table all the same.
      if (code === undefined) void report(seated);
      throw error;
    },
  );
}
