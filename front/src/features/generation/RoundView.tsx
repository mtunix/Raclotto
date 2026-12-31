import { useState } from "react";
import { Alert, Button, Card, Checkbox, Flex, Modal, Skeleton, Typography } from "antd";
import { EditOutlined, TeamOutlined, UserAddOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useGetAvailableCounts, useListIngredients } from "../../api/generated/endpoints/ingredients/ingredients";
import type { UserSummaryDto } from "../../api/generated/model";
import { useLanguage } from "../../lib/language";
import { MAX_ROUND } from "../../model/limits";
import { useCurrentSession } from "../../shared/currentSession";
import { UserAvatar } from "../../shared/UserAvatar/UserAvatar";
import { AllergenReviewModal } from "../ingredients/components/AllergenReviewModal";
import { countOr } from "./countOr";
import { CountRow } from "./CountStepper";
import type { RollCount } from "./GenerateView/useClassicRollCounts";
import styles from "./GenerateView/GenerateView.module.css";
import { RollOptions } from "./RollOptions";
import { type RoundOutcome as Outcome, type TableRound, useRoundMembers } from "./round";
import { SeatGuestForm } from "./SeatGuestForm";
import "./RoundView.css";

interface RoundOutcomeProps {
  outcome: Outcome;
  pending: boolean;
  rollFor: (userId: number) => void;
  onReview: () => void;
}

/** How many pans there are, and who got none; that is only for whoever rolled, who can do something about it. */
function RoundOutcome({ outcome: { pans, skipped, alreadyRolled }, pending, rollFor, onReview }: RoundOutcomeProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useCurrentSession();
  const waiting = skipped.filter(({ unchecked }) => unchecked > 0);
  return (
    <Alert
      type={skipped.length > 0 ? "warning" : alreadyRolled ? "info" : "success"}
      showIcon
      className="round-outcome"
      title={alreadyRolled ? t("round.alreadyRolled") : t("round.rolled", { count: pans.length })}
      description={
        <Flex vertical gap={8}>
          {alreadyRolled && <span>{t("round.alreadyRolledHint")}</span>}
          {skipped.map(({ user, unchecked }) => (
            <span key={user.id}>
              {unchecked > 0 ? t("round.skippedUnchecked", { name: user.name, count: unchecked }) : t("round.skipped", { name: user.name })}
            </span>
          ))}
          <Flex wrap="wrap" gap={8}>
            {waiting.length > 0 && <Button onClick={onReview}>{t("ingredient.reviewTitle")}</Button>}
            {waiting.map(({ user }) => (
              <Button key={user.id} loading={pending} onClick={() => rollFor(user.id)} className="round-roll-for">
                {t("round.rollFor", { name: user.name })}
              </Button>
            ))}
            <Button onClick={() => void navigate(`/${id}/history`)}>{t("round.toHistory")}</Button>
          </Flex>
        </Flex>
      }
    />
  );
}

interface RoundViewProps {
  round: TableRound;
  fill: RollCount;
  sauce: RollCount;
  canRoll: boolean;
  rollPreparationType: boolean;
  onRollPreparationTypeChange: (value: boolean) => void;
  rollCheese: boolean;
  onRollCheeseChange: (value: boolean) => void;
}

/** A pan for everyone at the table at once: who is in, how the pans are rolled, and who got none. */
export function RoundView({ round, fill, sauce, canRoll, rollPreparationType, rollCheese, ...change }: RoundViewProps) {
  const { t } = useTranslation();
  const session = useCurrentSession();
  const { key: sessionKey } = session;
  const { people, seated, ticked, tick } = useRoundMembers(session);
  const { data: counts } = useGetAvailableCounts({ session_key: sessionKey });
  const { data: ingredients } = useListIngredients({ session_key: sessionKey });
  // Here and not in the kitchen, which offers it only to whoever avoids an allergen themself (ADR 0034).
  const [reviewing, setReviewing] = useState(false);
  // Who the form is for: somebody new, or a guest whose diet is stated anew.
  const [seating, setSeating] = useState<UserSummaryDto | "new" | null>(null);
  const corrected = seating === "new" || seating === null ? undefined : seating;
  const language = useLanguage();
  const namesOf = (userIds: number[]) => (people ?? []).filter(({ id }) => userIds.includes(id)).map(({ name }) => name);
  const tooMany = ticked.length > MAX_ROUND;

  // Up to all there is: what each person may have of it differs, and the server caps each pan.
  const countRow = (label: string, roll: RollCount, available: number) => (
    <CountRow
      label={label}
      hint={`${t("generate.available")}: ${available}`}
      value={roll.count}
      min={0}
      max={available}
      onIncrement={roll.increment}
      onDecrement={roll.decrement}
      onChange={roll.change}
    />
  );
  const problem = tooMany
    ? t("round.tooMany", { count: MAX_ROUND })
    : people && ticked.length === 0
      ? t("round.nobodyTicked")
      : !canRoll && t("generate.pickACount");
  const options = {
    num_fill: fill.count,
    num_sauce: sauce.count,
    ...(rollPreparationType ? { roll_prep_type: true } : {}),
    roll_cheese: rollCheese,
  };

  const closeReview = () => {
    setReviewing(false);
    round.reviewed();
  };

  return (
    <Card className={styles.rollPanel} classNames={{ body: styles.rollPanelBody }}>
      <Typography.Paragraph type="secondary" className="round-explanation">{t("round.explanation")}</Typography.Paragraph>
      <Skeleton loading={people === undefined} active title={false} paragraph={{ rows: 3 }}>
        <ul className="round-members" aria-label={t("round.members")}>
          {people?.map((person) => (
            <li key={person.id} className="round-row">
              <Checkbox
                checked={ticked.includes(person.id)}
                onChange={({ target }) => tick(person.id, target.checked)}
                disabled={round.pending}
                classNames={{ root: "round-member", label: "round-member-label" }}
              >
                {/* Its initial would become part of the name. */}
                <span aria-hidden className="round-member-avatar">
                  <UserAvatar user={person} size={32} />
                </span>
                <span className="round-member-name">{person.name}</span>
              </Checkbox>
              {seated.includes(person.id) && (
                <Button
                  type="text"
                  icon={<EditOutlined />}
                  title={t("round.changeDietOf", { name: person.name })}
                  aria-label={t("round.changeDietOf", { name: person.name })}
                  className="round-diet"
                  onClick={() => setSeating(person)}
                />
              )}
            </li>
          ))}
        </ul>
      </Skeleton>
      <Button icon={<UserAddOutlined />} onClick={() => setSeating("new")} className="round-seat">
        {t("round.withoutPhone")}
      </Button>
      <Modal
        open={seating !== null}
        onCancel={() => setSeating(null)}
        footer={null}
        title={corrected ? t("round.changeDietOf", { name: corrected.name }) : t("round.withoutPhone")}
        centered
        destroyOnHidden
      >
        <SeatGuestForm guest={corrected} onSeated={() => setSeating(null)} />
      </Modal>
      {countRow(t("generate.fills"), fill, countOr(counts?.total_fill_count, fill.total))}
      {countRow(t("generate.sauces"), sauce, countOr(counts?.total_sauce_count, sauce.total))}
      <RollOptions
        sessionKey={sessionKey}
        rollPreparationType={rollPreparationType}
        onRollPreparationTypeChange={change.onRollPreparationTypeChange}
        rollCheese={rollCheese}
        onRollCheeseChange={change.onRollCheeseChange}
        disabled={round.pending}
      />
      <div className={styles.rollAction}>
        {round.earlier && people && (
          <Alert
            type="info"
            showIcon
            className="round-outcome"
            title={t("round.earlierRolled", { names: new Intl.ListFormat(language).format(namesOf(round.earlier)) })}
            description={t("round.earlierRolledHint")}
          />
        )}
        {round.awaitsCheck && !round.outcome && (
          <Alert
            type="warning"
            showIcon
            className="round-outcome"
            title={t("round.awaitsCheck")}
            description={<Button onClick={() => setReviewing(true)}>{t("ingredient.reviewTitle")}</Button>}
          />
        )}
        {reviewing && ingredients && (
          <AllergenReviewModal ingredients={ingredients} sessionKey={sessionKey} onClose={closeReview} />
        )}
        {round.outcome ? (
          <>
            <RoundOutcome outcome={round.outcome} pending={round.pending} rollFor={(userId) => round.rollFor(userId, options)} onReview={() => setReviewing(true)} />
            {/* Not the roll itself: a second tap must not get everybody another pan. */}
            <Button size="large" block onClick={round.clear} disabled={round.pending}>
              {t("round.another")}
            </Button>
          </>
        ) : (
          <>
            <Button
              type="primary"
              size="large"
              block
              icon={<TeamOutlined />}
              loading={round.pending}
              disabled={Boolean(problem) || people === undefined}
              onClick={() => round.roll(ticked, options)}
            >
              {t("round.roll", { count: ticked.length })}
            </Button>
            {problem && <Typography.Text type="secondary" className={styles.rollActionHint}>{problem}</Typography.Text>}
          </>
        )}
      </div>
    </Card>
  );
}
