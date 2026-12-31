import { useEffect, useState } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import {
  saveEventConfig,
  savePartyEventConfig,
  useListEventConfigs,
  useListEventTypes,
  useListPartyEventConfigs,
} from "../../api/generated/endpoints/events/events";
import { EventType, SharedEventType, type PartyDto, type SessionDto } from "../../api/generated/model";
import { type Change, report } from "../../lib/api/changes";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { useChange } from "../../lib/api/useChange";
import { canManageParty } from "../../model/permissions";

/** A session's own event configs, or the ones a party shares across its sessions. */
export type EventConfigScope = { session: SessionDto } | { party: PartyDto };

export interface EventSetting {
  enabled: boolean;
  /** The shortest pause between two, in minutes; null while the field is empty, which stands for the type's own. */
  frequency_minutes: number | null;
}

export interface EventConfigRow extends EventSetting {
  type: EventType;
  /** The pause the type has until somebody sets another. */
  ownPause: number;
  /** Set by the session's party over its own config: shown, never changed or saved here. */
  byParty: boolean;
}

// Every event type the backend evaluates; configs of other types are left out.
const EVENT_TYPES: readonly EventType[] = Object.values(EventType);
const SHARED_TYPES: readonly SharedEventType[] = Object.values(SharedEventType);
const isShared = (type: EventType): type is SharedEventType => SHARED_TYPES.some((shared) => shared === type);

type Draft = Partial<Record<EventType, EventSetting>>;

/** What is sent: a pause nobody set is left out, or it would no longer follow the type's own. */
type SentSetting = { enabled: boolean; frequency_minutes?: number };

interface Target {
  types: readonly EventType[];
  mayChange: boolean;
  send: (type: EventType, setting: SentSetting) => Promise<unknown>;
  saved: Change;
}

function targetOf(scope: EventConfigScope): Target {
  if ("party" in scope) {
    const { party } = scope;
    return {
      types: SHARED_TYPES,
      mayChange: canManageParty(party),
      send: (type, setting) =>
        isShared(type) ? savePartyEventConfig({ party_id: party.id, event_type: type, ...setting }) : Promise.resolve(),
      saved: { type: "partyEventConfigsChanged" },
    };
  }
  const { session } = scope;
  return {
    types: EVENT_TYPES,
    mayChange: session.may_manage,
    send: (type, setting) => saveEventConfig({ session_key: session.key, event_type: type, ...setting }),
    saved: { type: "eventConfigsChanged", sessionKey: session.key },
  };
}

/**
 * The event configs of a session or a party as a form: loaded, edited as a draft, saved together, of which only what
 * changed is sent. Loaded again, they replace whatever isn't being changed here; another party's start over. The draft
 * is clean once it matches what was loaded or saved.
 */
export function useEventConfigEditor(scope: EventConfigScope) {
  const { t } = useTranslation();
  const target = targetOf(scope);
  const owner = "party" in scope ? `party ${scope.party.id}` : scope.session.key;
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
  const { data: eventTypes, error: typesError } = useListEventTypes({ swr });
  const { pending: saving, run } = useChange();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [baseline, setBaseline] = useState<Draft | null>(null);
  const [loadedFrom, setLoadedFrom] = useState<typeof data>(undefined);
  const [draftOf, setDraftOf] = useState(owner);
  if (owner !== draftOf) {
    setDraftOf(owner);
    setLoadedFrom(undefined);
    setDraft(null);
    setBaseline(null);
  }

  const configOf = (type: EventType) => data?.find((config) => config.event_type === type);
  const ownPause = (type: EventType) => eventTypes?.find((each) => each.event_type === type)?.pause_minutes ?? 0;

  const settingIn = (settings: Draft | null, type: EventType): EventSetting & { frequency_minutes: number } => {
    const { enabled, frequency_minutes } = settings?.[type] ?? { enabled: true, frequency_minutes: null };
    return { enabled, frequency_minutes: frequency_minutes ?? ownPause(type) };
  };
  const changed = (type: EventType) => {
    const [now, before] = [settingIn(draft, type), settingIn(baseline, type)];
    return now.enabled !== before.enabled || now.frequency_minutes !== before.frequency_minutes;
  };
  // Only a session lists its party's configs, which override its own.
  const byParty = (type: EventType) => "session" in scope && (configOf(type)?.party_id ?? null) !== null;

  if (data && eventTypes && data !== loadedFrom) {
    setLoadedFrom(data);
    const loaded = Object.fromEntries(
      target.types.map((type): [EventType, EventSetting] => {
        const config = configOf(type);
        return [type, { enabled: config?.enabled ?? true, frequency_minutes: config?.frequency_minutes ?? ownPause(type) }];
      }),
    );
    const kept = draft ? Object.fromEntries(target.types.filter((type) => !byParty(type) && changed(type)).map((type) => [type, draft[type]])) : {};
    setDraft({ ...loaded, ...kept });
    setBaseline(loaded);
  }

  const failure: unknown = error ?? typesError;
  useEffect(() => {
    if (failure) void message.error(t("settings.loadFailed"));
  }, [failure, t]);

  // Whoever may no longer save sees what is in force instead of what they were changing.
  const shown = target.mayChange ? draft : baseline;
  const changes = target.mayChange ? target.types.filter((type) => !byParty(type) && changed(type)) : [];
  const dirty = changes.length > 0;
  const rows: EventConfigRow[] =
    shown === null
      ? []
      : target.types.map((type) => ({ ...settingIn(shown, type), ...shown[type], type, ownPause: ownPause(type), byParty: byParty(type) }));

  function change(type: EventType, setting: Partial<EventSetting>) {
    setDraft((current) => current && { ...current, [type]: { ...settingIn(current, type), ...setting } });
  }

  function sent(type: EventType): SentSetting {
    const { enabled, frequency_minutes } = settingIn(draft, type);
    const nobodySetIt = (configOf(type)?.frequency_minutes ?? null) === null && frequency_minutes === ownPause(type);
    // One inherited from the global config goes along, or the session's new config would fall back to the type's own.
    return nobodySetIt ? { enabled } : { enabled, frequency_minutes };
  }

  function save() {
    if (!dirty || saving) return;
    void run(
      () =>
        Promise.all(changes.map((type) => target.send(type, sent(type)))).then(() => {
          setBaseline(draft);
          void report(target.saved);
        }),
      { failed: t("common.saveFailed"), succeeded: t("common.saved") },
    );
  }

  return { loading: draft === null, readOnly: !target.mayChange, saving, dirty, rows, change, save };
}
