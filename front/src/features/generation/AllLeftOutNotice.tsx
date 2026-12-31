import { Alert, Button } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useGetAvailableCounts } from "../../api/generated/endpoints/ingredients/ingredients";
import type { IngredientForUserDto } from "../../api/generated/model";
import { useCurrentSession } from "../../shared/currentSession";

/** With nothing to draw, says how much of it the user left out themself; nothing while there is something to draw. */
export function AllLeftOutNotice({ ingredients }: { ingredients: IngredientForUserDto[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const session = useCurrentSession();
  const { data: counts } = useGetAvailableCounts({ session_key: session.key });
  const left = ingredients.filter((ingredient) => ingredient.available && ingredient.left_out).length;
  if (!counts || counts.fill_count + counts.sauce_count > 0 || left === 0) return null;

  return (
    <Alert
      type="info"
      showIcon
      className="mb-16"
      title={t("generate.allLeftOut", { count: left })}
      description={<Button onClick={() => void navigate(`/${session.id}/add`)}>{t("generate.takeBack")}</Button>}
    />
  );
}
