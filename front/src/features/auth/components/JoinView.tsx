import { useEffect, useState } from "react";
import { Alert, Button, Card, Form, Input, Typography } from "antd";
import { useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { joinAsGuest, lookupJoinCode } from "../../../api/generated/endpoints/auth/auth";
import type { JoinLookupDto } from "../../../api/generated/model";
import { useAuthStore } from "../../../AuthSlice";
import { askOnce } from "../../../lib/api/askOnce";
import { failedStatus, linkNotChecked } from "../../../lib/api/failedRequest";
import { useChange } from "../../../lib/api/useChange";
import { LoadingPage } from "../../../shared/Loading/Loading";
import { DietPicker } from "../../../shared/DietPicker/DietPicker";
import { normalizeDiet } from "../../../model/diet";
import { useDietPreferences } from "../../../shared/useDietPreferences";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import "./auth.css";


type Lookup = { state: "loading" } | { state: "invalid" } | { state: "unchecked"; why: string } | { state: "found"; session: JoinLookupDto };

/** Where a session's join link leads: guests join with a name, signed-in users go straight to the session. */
export function JoinView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { code = "" } = useParams<{ code: string }>();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const { prefs, setChecked } = useDietPreferences();
  const [lookup, setLookup] = useState<Lookup>({ state: "loading" });
  const { pending: joining, run } = useChange();
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // The generated client puts path parameters into the URL as they are.
    void lookupJoinCode(encodeURIComponent(code))
      .then((session) => {
        if (cancelled) return;
        if (isAuthenticated && session.active) {
          void navigate(`/${session.session_id}/generate`, { replace: true });
          return;
        }
        setLookup({ state: "found", session });
      })
      .catch((failed: unknown) => {
        if (cancelled) return;
        if (failedStatus(failed) === 400) setLookup({ state: "invalid" });
        else setLookup({ state: "unchecked", why: linkNotChecked(failed, t, t("join.notChecked")) });
      });
    return () => {
      cancelled = true;
    };
  }, [code, isAuthenticated, navigate, checks, t]);

  function checkAgain() {
    setLookup({ state: "loading" });
    setChecks((count) => count + 1);
  }

  function onFinish(values: { name: string }) {
    const name = values.name.trim();
    setError(null);
    void run(
      () =>
        // The diet isn't part of the question: joining again states it anew.
        askOnce(["join", code, name], (join_id) =>
          joinAsGuest({ join_code: code, name, join_id, ...normalizeDiet(prefs) }),
        ).then((result) => {
          useAuthStore.getState().login(result.token, result.user);
          return navigate(`/${result.session.id}/generate`);
        }),
      { failed: t("join.failed"), showFailure: setError },
    );
  }

  if (lookup.state === "loading") {
    return <LoadingPage />;
  }

  const signInInstead = (
    <Button
      type="link"
      block
      size="large"
      onClick={() => navigate(`/login?next=${encodeURIComponent(`/join/${code}`)}`)}
      className="auth-switch"
    >
      {t("join.haveAccount")}
    </Button>
  );

  if (lookup.state === "unchecked") {
    return (
      <div className="auth-page">
        <Card title={t("join.title")} className="auth-card">
          <Alert type="warning" showIcon title={lookup.why} className="mb-16" />
          <Button type="primary" block size="large" onClick={checkAgain}>
            {t("join.checkAgain")}
          </Button>
          {signInInstead}
        </Card>
      </div>
    );
  }

  if (lookup.state === "invalid" || !lookup.session.active) {
    return (
      <div className="auth-page">
        <Card title={t("join.title")} className="auth-card">
          <Alert
            type={lookup.state === "invalid" ? "error" : "info"}
            showIcon
            title={lookup.state === "invalid" ? t("join.invalidLink") : t("join.closedSession")}
            className="mb-16"
          />
          {signInInstead}
        </Card>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <Card title={t("join.titleSession", { name: lookup.session.session_name })} className="auth-card">
        <Typography.Paragraph type="secondary">{t("join.explanation")}</Typography.Paragraph>
        {error && (
          <Alert title={error} type="error" showIcon closable={{ onClose: () => setError(null) }} className="mb-24" />
        )}
        <Form name="join" layout="vertical" autoComplete="off" onFinish={onFinish} disabled={joining}>
          <Form.Item
            label={t("auth.name")}
            name="name"
            rules={[{ required: true, whitespace: true, message: t("auth.nameRequired") }]}
            className="mb-24"
          >
            <Input size="large" placeholder={t("auth.namePlaceholder")} maxLength={MAX_NAME_LENGTH} />
          </Form.Item>
          <Form.Item label={t("settings.allOkToSnack")} className="mb-24">
            <DietPicker values={prefs} onChange={setChecked} disabled={joining} />
          </Form.Item>
          <Form.Item className="mb-16">
            <Button type="primary" htmlType="submit" block size="large" loading={joining}>
              {t("join.join")}
            </Button>
          </Form.Item>
        </Form>
        {signInInstead}
      </Card>
    </div>
  );
}
