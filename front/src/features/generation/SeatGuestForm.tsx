import { useState } from "react";
import { Alert, Button, Checkbox, Form, Input, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { UserSummaryDto } from "../../api/generated/model";
import { useChange } from "../../lib/api/useChange";
import { useLanguage } from "../../lib/language";
import type { Allergen } from "../../model/diet";
import { MAX_NAME_LENGTH } from "../../model/limits";
import { useCurrentSession } from "../../shared/currentSession";
import { AvoidsPicker, EatsPicker, type GuestEats } from "./GuestDietPicker";
import { dietSentence, guestDiet } from "./guestDiet";
import { seat } from "./round";

interface SeatGuestFormProps {
  /** Whose diet is stated anew; left out for somebody new. */
  guest?: UserSummaryDto;
  onSeated: () => void;
}

interface SeatGuestFields {
  name: string;
  /** Both undefined until said, whatever is stored for a guest already. */
  eats?: GuestEats;
  avoids?: Allergen[];
  asked?: boolean;
}

/** Somebody without a phone: a name and what they eat, which whoever enters it has to have asked. */
export function SeatGuestForm({ guest, onSeated }: SeatGuestFormProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const session = useCurrentSession();
  const [form] = Form.useForm<SeatGuestFields>();
  const name = Form.useWatch("name", form) ?? guest?.name ?? "";
  const eats = Form.useWatch("eats", form);
  const avoids = Form.useWatch("avoids", form);
  const diet = guestDiet(eats, avoids);
  const { pending, run } = useChange();
  const [error, setError] = useState<string | null>(null);
  // The name turned out to be that of somebody seated before.
  const [known, setKnown] = useState(false);

  function send({ name: person, eats: said, avoids: avoided }: SeatGuestFields, samePerson: boolean) {
    const stated = guestDiet(said, avoided);
    if (!stated) return;
    setError(null);
    let seated = false;
    void run(
      () =>
        seat(session, { name: person.trim(), ...stated, same_person: samePerson }).then((answer) => {
          seated = answer === "seated";
          setKnown(answer === "known");
        }),
      {
        failed: t("round.seatFailed"),
        byStatus: { 400: t("round.nameTaken") },
        showFailure: setError,
      },
    ).then(() => {
      if (seated) onSeated();
    });
  }

  function changeFields(changed: Partial<SeatGuestFields>) {
    if ("name" in changed) setKnown(false);
    // What they confirmed is no longer what gets stored.
    if ("eats" in changed || "avoids" in changed) form.setFieldValue("asked", false);
  }

  return (
    <Form
      form={form}
      name="seat-guest"
      layout="vertical"
      autoComplete="off"
      initialValues={{ name: guest?.name ?? "" }}
      onValuesChange={changeFields}
      onFinish={(fields) => send(fields, guest !== undefined)}
      disabled={pending}
    >
      {guest ? (
        <Alert type="warning" showIcon title={t("round.correctWarning")} description={t("round.correctExplanation")} className="mb-16" />
      ) : (
        <Typography.Paragraph type="secondary">{t("round.seatExplanation")}</Typography.Paragraph>
      )}
      <Form.Item
        label={t("auth.name")}
        name="name"
        rules={[{ required: true, whitespace: true, message: t("round.nameRequired") }]}
      >
        <Input size="large" maxLength={MAX_NAME_LENGTH} readOnly={guest !== undefined} />
      </Form.Item>
      <Form.Item name="eats" rules={[{ validator: (_, said?: GuestEats) => (said?.vegan ? Promise.resolve() : Promise.reject(new Error(t("round.eatsFirst")))) }]}>
        <EatsPicker disabled={pending} />
      </Form.Item>
      <Form.Item name="avoids" rules={[{ validator: (_, said?: Allergen[]) => (said ? Promise.resolve() : Promise.reject(new Error(t("round.avoidsFirst")))) }]}>
        <AvoidsPicker disabled={pending} />
      </Form.Item>
      <p className="diet-picker-note round-diet-note">{t("diet.allergenNote")}</p>
      <div role="status">
        {diet && <Typography.Paragraph strong className="round-summary">{dietSentence(name, diet, t, language)}</Typography.Paragraph>}
      </div>
      <Form.Item
        name="asked"
        valuePropName="checked"
        rules={[{ validator: (_, asked) => (asked ? Promise.resolve() : Promise.reject(new Error(t("round.askFirst")))) }]}
      >
        <Checkbox>{t("round.asked")}</Checkbox>
      </Form.Item>
      {error && <Alert type="error" showIcon title={error} className="mb-16" />}
      {known ? (
        <Alert
          type="warning"
          showIcon
          title={t("round.guestKnown", { name: name.trim() })}
          description={
            <>
              <Typography.Paragraph>{t("round.guestKnownHint")}</Typography.Paragraph>
              <Button loading={pending} onClick={() => void form.validateFields().then((fields) => send(fields, true), () => {})}>
                {t("round.samePerson")}
              </Button>
            </>
          }
        />
      ) : (
        <Button type="primary" htmlType="submit" block size="large" loading={pending}>
          {guest ? t("round.correct") : t("round.seat")}
        </Button>
      )}
    </Form>
  );
}
