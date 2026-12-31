import { pairDisplay, unpairDisplay } from "../../api/generated/endpoints/displays/displays";
import type { DisplayDto, SessionDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";

/** The section of the session's settings, as its address names it. */
export const SCREENS = "screens";

/** What to open on the TV, short enough to type with a remote control. */
export const tvAddress = () => `${window.location.host}/tv`;

/** Pairing screens with a session by the code they show, and taking them out again; each reported. */
export const screens = {
  pair(session: SessionDto, code: string): Promise<void> {
    return pairDisplay({ session_key: session.key, code }).then(() => report({ type: "displaysChanged", sessionKey: session.key }));
  },

  unpair(session: SessionDto, display: DisplayDto): Promise<void> {
    return unpairDisplay(display.id).then(() => report({ type: "displaysChanged", sessionKey: session.key }));
  },
};
