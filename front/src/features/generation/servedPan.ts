import { useEffect, useRef } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { useAuthStore } from "../../AuthSlice";
import { getPan } from "../../api/generated/endpoints/pans/pans";
import type { PanDto, SessionDto } from "../../api/generated/model";
import { failedStatus } from "../../lib/api/failedRequest";
import { dismissRounds } from "../../shared/EventDisplay/sessionEvents";

/**
 * Opens the pan the address names (`?pan=`), where the notice of a round leads, with `serve`, and settles the notice.
 * Only the user's own: SQLite gives a deleted pan's id out again.
 */
export function useServedPan(session: SessionDto, serve: (pan: PanDto) => boolean) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const userId = useAuthStore((state) => state.user?.id);
  const panId = Number(params.get("pan"));
  const latestRef = useRef({ serve, setParams, t });
  useEffect(() => {
    latestRef.current = { serve, setParams, t };
  });

  const { id: sessionId, key: sessionKey } = session;
  useEffect(() => {
    if (!panId || userId === undefined) return;
    let left = false;
    const settle = () => {
      dismissRounds(sessionKey, userId, panId).catch((error: unknown) => console.error("Failed to dismiss the round:", error));
    };
    getPan(panId)
      .then(
        (pan) => (pan.user_id === userId && pan.session_id === sessionId ? pan : null),
        (error: unknown) => {
          if (failedStatus(error) === 404) return null;
          throw error;
        },
      )
      .then((pan) => {
        if (left) return;
        if (pan === null) void message.info(latestRef.current.t("round.panGone"));
        if (pan === null || latestRef.current.serve(pan)) settle();
      })
      .catch(() => {
        // The notice stays, to try again.
        if (!left) void message.error(latestRef.current.t("round.panFailed"));
      })
      .finally(() => {
        if (!left) latestRef.current.setParams({}, { replace: true, preventScrollReset: true });
      });
    return () => {
      left = true;
    };
  }, [panId, userId, sessionId, sessionKey]);
}
