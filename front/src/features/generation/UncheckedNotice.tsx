import { useState } from "react";
import { Alert, Button } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useGetAvailableCounts, useListIngredients } from "../../api/generated/endpoints/ingredients/ingredients";
import type { AvailableCountsDto } from "../../api/generated/model";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { useCurrentSession } from "../../shared/currentSession";

const uncheckedOf = (counts?: AvailableCountsDto) => (counts ? counts.unchecked_fill_count + counts.unchecked_sauce_count : 0);

// Others at the table may be checking right now; what they check is in the next roll.
const POLL_MS = 10_000;

/** How much stays out of the user's pans until someone checks it, and the way to do that; nothing without an allergen avoided. */
export function UncheckedNotice() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const session = useCurrentSession();
  // A number, not a function: SWR asks one only once, before the first counts are in, and `onErrorRetry` never.
  const [waiting, setWaiting] = useState(false);
  const refreshInterval = waiting ? POLL_MS : 0;
  const { data: counts } = useGetAvailableCounts({ session_key: session.key }, { swr: { refreshInterval, onErrorRetry } });
  const unchecked = uncheckedOf(counts);
  if (waiting !== unchecked > 0) setWaiting(unchecked > 0);
  // The bandit's reels show the list.
  useListIngredients({ session_key: session.key }, { swr: { refreshInterval, onErrorRetry } });
  if (unchecked === 0) return null;

  return (
    <Alert
      type="warning"
      showIcon
      className="mb-16"
      title={t("generate.unchecked", { count: unchecked })}
      description={
        <Button onClick={() => void navigate(`/${session.id}/add`)}>{t("generate.checkThem")}</Button>
      }
    />
  );
}
