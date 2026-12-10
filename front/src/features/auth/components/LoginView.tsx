import { useState } from "react";
import { Form, Input, Button, Card, Alert } from "antd";
import { Link, useNavigate, useSearchParams } from "react-router";
import { login } from "../../../api/generated/endpoints/auth/auth";
import { UnauthorizedError } from "../../../lib/api/transport";
import { failedStatus, failureMessage } from "../../../lib/api/failedRequest";
import { useAuthStore } from "../../../AuthSlice";
import { useTranslation } from "react-i18next";
import "./auth.css";

export function LoginView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Only a path inside the app, so a link can't send the user elsewhere after signing in.
  const next = searchParams.get("next");
  const afterSignIn = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  const signIn = useAuthStore((state) => state.login);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFinish = (values: { email: string; password: string }) => {
    setLoading(true);
    setError(null);
    void login({ name_or_email: values.email, password: values.password })
      .then(({ token, user }) => {
        signIn(token, user);
        void navigate(afterSignIn);
      })
      .catch((err: unknown) => {
        setError(
          err instanceof UnauthorizedError
            ? t("auth.invalidCredentials")
            : failedStatus(err) === 429
              ? t("auth.tooManyAttempts")
              : failureMessage(err, t, t("auth.loginFailed")),
        );
      })
      .finally(() => setLoading(false));
  };

  return (
    <div className="auth-page">
      <Card title={t("auth.welcomeBack")} className="auth-card">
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
          name="login"
          onFinish={onFinish}
          layout="vertical"
          autoComplete="off"
        >
          <Form.Item
            label={t("auth.emailOrName")}
            name="email"
            rules={[{ required: true, message: t("auth.emailOrNameRequired") }]}
            className="mb-24"
          >
            <Input
              size="large"
              placeholder={t("auth.emailOrNamePlaceholder")}
            />
          </Form.Item>

          <Form.Item
            label={t("auth.password")}
            name="password"
            rules={[{ required: true, message: t("auth.passwordRequired") }]}
            className="mb-24"
          >
            <Input.Password
              size="large"
              placeholder={t("auth.passwordPlaceholder")}
            />
          </Form.Item>

          <Form.Item className="mb-0">
            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={loading}
            >
              {t("auth.login")}
            </Button>
          </Form.Item>
        </Form>
        <div className="auth-links">
          <span>
            {t("auth.noAccount")} <Link to="/register">{t("auth.register")}</Link>
          </span>
          <Link to="/rules">{t("rules.newHere")}</Link>
        </div>
      </Card>
    </div>
  );
}
