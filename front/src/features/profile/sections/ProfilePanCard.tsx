import { EnvironmentOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { PanDto } from "../../../api/generated/model";
import { displayName } from "../../../shared/displayName";
import { formatDateTime, formatWhen, useLanguage } from "../../../lib/language";
import { PanCard, PanCardHeader, PanCardIngredients, PanScore } from "../../../shared/PanCard/PanCard";
import { PanActionsMenu } from "../../history/components/PanActionsMenu";

/** One of the user's pans in their frame, with the place it was rolled in; its author can delete it from its menu. */
export function ProfilePanCard({ pan }: { pan: PanDto }) {
  const { t } = useTranslation();
  const language = useLanguage();

  return (
    <PanCard author={pan.author} highlights={pan.highlights}>
      <PanCardHeader
        title={displayName(pan.name, t)}
        meta={
          <>
            <EnvironmentOutlined aria-label={t("profile.place")} />
            <span>{pan.session_name}</span>
            <span aria-hidden>·</span>
            <time dateTime={pan.timestamp} title={formatDateTime(pan.timestamp, language)}>
              {formatWhen(pan.timestamp, language)}
            </time>
          </>
        }
        extra={
          <>
            <PanScore rating={pan.rating} count={pan.ratings.length} />
            <PanActionsMenu pan={pan} />
          </>
        }
      />
      <PanCardIngredients ingredients={pan.ingredients} />
    </PanCard>
  );
}
