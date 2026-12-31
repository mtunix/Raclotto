import { useState, useEffect } from "react";
import { Form, Input, Button, Card, Alert } from "antd";
import { Link, useLocation, useNavigate } from "react-router";
import { lookupInvite, register } from "../../../api/generated/endpoints/auth/auth";
import { useTranslation } from "react-i18next";
import { DietPicker } from "../../../shared/DietPicker/DietPicker";
import { ProfilePictureManager } from "../../../shared/ProfilePictureManager";
import { useAuthStore } from "../../../AuthSlice";
import { normalizeDiet } from "../../../model/diet";
import { useDietPreferences } from "../../../shared/useDietPreferences";
import { failedStatus, linkNotChecked, MIN_PASSWORD_LENGTH } from "../../../lib/api/failedRequest";
import { useChange } from "../../../lib/api/useChange";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import "./auth.css";

export function RegisterView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [lookingUp, setLookingUp] = useState(false);
  const { pending: registering, run } = useChange();
  const loading = lookingUp || registering;
  const [error, setError] = useState<string | null>(null);
  const [profilePicture, setProfilePicture] = useState<string | null>(null);

  // Dietary preferences state
  const { prefs: tagValues, setChecked } = useDietPreferences();

  const [form] = Form.useForm();
  const [invitePrefilled, setInvitePrefilled] = useState(false);

  // Prefill the invite token if ?token=... is present in the URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get("token");

    if (!token) {
      return;
    }

    let cancelled = false;

    const fetchInvite = async () => {
      setLookingUp(true);
      // The generated client puts path parameters into the URL as they are.
      await lookupInvite(encodeURIComponent(token))
        .then(() => {
          if (!cancelled) {
            form.setFieldsValue({ token });
            setInvitePrefilled(true);
            setError(null);
          }
        })
        .catch((err: unknown) => {
          console.error("Failed to load invite by token:", err);
          if (cancelled) return;
          if (failedStatus(err) === 400) {
            setError(t("auth.inviteTokenInvalid"));
          } else {
            // It may be right all the same.
            form.setFieldsValue({ token });
            setError(linkNotChecked(err, t, t("auth.inviteNotChecked")));
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLookingUp(false);
          }
        });
    };

    void fetchInvite();

    return () => {
      cancelled = true;
    };
  }, [location.search, form, t]);


  const onFinish = (values: {
    token: string;
    email?: string;
    name: string;
    password: string;
    confirmPassword: string;
  }) => {
    if (values.password !== values.confirmPassword) {
      setError(t("auth.passwordsDoNotMatch"));
      return;
    }

    setError(null);
    void run(
      () =>
        register({
          token: values.token,
          ...(values.email ? { email: values.email } : {}),
          name: values.name,
          password: values.password,
          ...(profilePicture ? { profile_picture: profilePicture } : {}),
          ...normalizeDiet(tagValues),
        }).then((result) => {
          useAuthStore.getState().login(result.token, result.user);
          return navigate("/");
        }),
      { failed: t("auth.registrationFailed"), showFailure: setError },
    );
  };

  return (
    <div className="auth-page">
      <Card title={t("auth.createAccount")} className="auth-card">
        {error && (
          <Alert
            title={error}
            type="error"
            showIcon
            closable={{ onClose: () => setError(null) }}
            className="mb-24"
          />
        )}
        <Form
          name="register"
          form={form}
          onFinish={onFinish}
          layout="vertical"
          autoComplete="off"
        >
          {invitePrefilled && (
            <Alert type="success" showIcon title={t("auth.invited")} className="auth-invited" />
          )}
          {/* The link's token needs no typing: the field stays in the form, out of sight. */}
          <Form.Item
            label={t("auth.inviteToken")}
            name="token"
            rules={[{ required: true, message: t("auth.inviteTokenRequired") }]}
            className="mb-24"
            hidden={invitePrefilled}
          >
            <Input
              size="large"
              placeholder={t("auth.inviteTokenPlaceholder")}
              disabled={invitePrefilled}
            />
          </Form.Item>

          <Form.Item
            label={t("auth.email")}
            name="email"
            rules={[{ type: "email", message: t("auth.emailInvalid") }]}
            extra={t("auth.emailOptional")}
            className="mb-24"
          >
            <Input size="large" placeholder={t("auth.emailPlaceholder")} />
          </Form.Item>

          <Form.Item
            label={t("auth.name")}
            name="name"
            rules={[{ required: true, whitespace: true, message: t("auth.nameRequired") }]}
            className="mb-24"
          >
            <Input size="large" placeholder={t("auth.namePlaceholder")} maxLength={MAX_NAME_LENGTH} />
          </Form.Item>

          <Form.Item
            label={t("auth.password")}
            name="password"
            rules={[
              { required: true, message: t("auth.passwordRequired") },
              { min: MIN_PASSWORD_LENGTH, message: t("auth.passwordTooShort", { count: MIN_PASSWORD_LENGTH }) },
            ]}
            className="mb-24"
          >
            <Input.Password
              size="large"
              placeholder={t("auth.passwordPlaceholder")}
            />
          </Form.Item>

          <Form.Item
            label={t("auth.confirmPassword")}
            name="confirmPassword"
            dependencies={["password"]}
            rules={[
              { required: true, message: t("auth.confirmPasswordRequired") },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue("password") === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(
                    new Error(t("auth.passwordsDoNotMatch")),
                  );
                },
              }),
            ]}
            className="mb-24"
          >
            <Input.Password
              size="large"
              placeholder={t("auth.confirmPasswordPlaceholder")}
            />
          </Form.Item>

          <Form.Item
            label={t("auth.profilePicture")}
            className="mb-24"
          >
            <ProfilePictureManager
              currentPicture={profilePicture}
              onPictureChange={setProfilePicture}
              disabled={loading}
              size={120}
              showLabel={false}
              directMode={true}
              hideAvatar={true}
            />
          </Form.Item>

          <Form.Item
            label={t("settings.allOkToSnack")}
            className="mb-24"
          >
            <DietPicker values={tagValues} onChange={setChecked} disabled={loading} />
          </Form.Item>

          <Form.Item className="mb-0">
            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={loading}
            >
              {t("auth.register")}
            </Button>
          </Form.Item>
        </Form>
        <div className="auth-links">
          <span>
            {t("auth.haveAccount")} <Link to="/login">{t("auth.login")}</Link>
          </span>
        </div>
      </Card>
    </div>
  );
}
