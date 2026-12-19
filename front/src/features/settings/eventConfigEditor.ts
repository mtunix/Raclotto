import { useEffect, useState } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import {
  saveEventConfig,
  savePartyEventConfig,
  useListEventConfigs,
  useListPartyEventConfigs,
} from "../../api/generated/endpoints/events/events";
import { EventType, SharedEventType, type EventConfigDto, type MeDto, type PartyDto, type SessionDto } from "../../api/generated/model";
import { useAuthStore } from "../../AuthSlice";
import { type Change, report } from "../../lib/api/changes";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { useChange } from "../../lib/api/useChange";
import { canManageParty, canManageSession } from "../../model/permissions";

/** A session's own event configs, or the ones a party shares across its sessions. */
export type EventConfigScope = { session: SessionDto } | { party: PartyDto };

export interface EventSetting {
  enabled: boolean;
  frequency_minutes: number | null;
}

export interface EventConfigRow extends EventSetting {
  type: EventType;
  /** Set by the session's party over its own config: shown, never changed or saved here. */
  byParty: boolean;
}

/** What an event type without a config starts from: enabled, once an hour. */
const DEFAULT: EventSetting = { enabled: true, frequency_minutes: 60 };

// Every event type the backend evaluates; configs of other types are left out.
const EVENT_TYPES: readonly EventType[] = Object.values(EventType);
const SHARED_TYPES: readonly SharedEventType[] = Object.values(SharedEventType);
const isShared = (type: EventType): type is SharedEventType => SHARED_TYPES.some((shared) => shared === type);

type Draft = Partial<Record<EventType, EventSetting>>;

interface Target {
  types: readonly EventType[];
  mayChange: (user: MeDto | null) => boolean;
  send: (type: EventType, setting: EventSetting) => Promise<unknown>;
  saved: Change;
}

function targetOf(scope: EventConfigScope): Target {
  if ("party" in scope) {
    const { party } = scope;
    return {
      types: SHARED_TYPES,
      mayChange: (user) => canManageParty(user, party),
      send: (type, setting) =>
        isShared(type) ? savePartyEventConfig({ party_id: party.id, event_type: type, ...setting }) : Promise.resolve(),
      saved: { type: "partyEventConfigsChanged" },
    };
  }
  const { session } = scope;
  return {
    types: EVENT_TYPES,
    mayChange: (user) => canManageSession(user, session),
    send: (type, setting) => saveEventConfig({ session_key: session.key, event_type: type, ...setting }),
    saved: { type: "eventConfigsChanged", sessionKey: session.key },
  };
}

function draftOf(types: readonly EventType[], configs: readonly EventConfigDto[]): Draft {
  const draft: Draft = {};
  for (const type of types) {
    const config = configs.find((candidate) => candidate.event_type === type);
    draft[type] = config
      ? { enabled: config.enabled, frequency_minutes: config.frequency_minutes ?? DEFAULT.frequency_minutes }
      : DEFAULT;
  }
  return draft;
}

const sameSetting = (a: EventSetting = DEFAULT, b: EventSetting = DEFAULT) =>
  a.enabled === b.enabled && a.frequency_minutes === b.frequency_minutes;

/**
 * The event configs of a session or a party as a form: loaded, edited as a draft, saved together. The draft
 * starts over whenever the configs are loaded again, and is clean once it matches what was loaded or saved.
 */
export function useEventConfigEditor(scope: EventConfigScope) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const target = targetOf(scope);
  const swr = { onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true };
  const own = useListEventConfigs(
    { session_key: "session" in scope ? scope.session.key : "" },
    { swr: { ...swr, enabled: "session" in scope } },
  );
  const shared = useListPartyEventConfigs(
    { party_id: "party" in scope ? scope.party.id : 0 },
    { swr: { ...swr, enabled: "party" in scope } },
  );
  const { data, error } = "party" in scope ? shared : own;
  const { pending: saving, run } = useChange();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [baseline, setBaseline] = useState<Draft | null>(null);
  const [loadedFrom, setLoadedFrom] = useState<typeof data>(undefined);

  if (data && data !== loadedFrom) {
    setLoadedFrom(data);
    const loaded = draftOf(target.types, data);
    setDraft(loaded);
    setBaseline(loaded);
  }

  useEffect(() => {
    if (error) void message.error(t("settings.loadFailed"));
  }, [error, t]);

  // Only a session lists its party's configs, which override its own.
  const byParty = (type: EventType) => (data ?? []).some((config) => config.event_type === type && config.party_id !== null);
  const editable = target.types.filter((type) => !("session" in scope && byParty(type)));
  const dirty = draft !== null && baseline !== null && editable.some((type) => !sameSetting(draft[type], baseline[type]));
  const rows: EventConfigRow[] =
    draft === null
      ? []
      : target.types.map((type) => ({ type, ...(draft[type] ?? DEFAULT), byParty: !editable.includes(type) }));

  function change(type: EventType, changes: Partial<EventSetting>) {
    setDraft((current) => (current ? { ...current, [type]: { ...(current[type] ?? DEFAULT), ...changes } } : current));
  }

  function save() {
    if (draft === null || !dirty || saving) return;
    const sent = draft;
    void run(
      () =>
        Promise.all(editable.map((type) => target.send(type, sent[type] ?? DEFAULT))).then(() => {
          setBaseline(sent);
          void report(target.saved);
        }),
      { failed: t("common.saveFailed"), succeeded: t("common.saved") },
    );
  }

  return { loading: draft === null, readOnly: !target.mayChange(user), saving, dirty, rows, change, save };
}
