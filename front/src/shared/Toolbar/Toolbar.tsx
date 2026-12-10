import type { ReactNode } from "react";
import { Dropdown, Modal, type MenuProps } from "antd";
import {
  DashboardOutlined,
  DownOutlined,
  HistoryOutlined,
  LogoutOutlined,
  ReadOutlined,
  SettingOutlined,
  TrophyOutlined,
  UserOutlined,
  ArrowLeftOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { NavLink, useNavigate } from "react-router";
import { useAuthStore } from "../../AuthSlice";
import { useAppStore } from "../../AppSlice";
import { useGetUserProfile } from "../../api/generated/endpoints/users/users";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { JoinLinkButton } from "../JoinLink/JoinLink";
import { BrandLogo } from "../BrandLogo/BrandLogo";
import { IngredientIcon, PanIcon } from "../icons/DomainIcons";
import { UserAvatar } from "../UserAvatar/UserAvatar";
import "./Toolbar.css";

interface Destination {
  path: string;
  label: string;
  icon: ReactNode;
}

/** The session's views, in the order the header and the phone's tab bar list them. */
function useDestinations(sessionId: number): Destination[] {
  const { t } = useTranslation();
  return [
    { path: `/${sessionId}/dashboard`, label: t("nav.dashboard"), icon: <DashboardOutlined /> },
    { path: `/${sessionId}/generate`, label: t("nav.draw"), icon: <PanIcon /> },
    { path: `/${sessionId}/history`, label: t("nav.history"), icon: <HistoryOutlined /> },
    { path: `/${sessionId}/add`, label: t("nav.ingredients"), icon: <IngredientIcon /> },
    { path: `/${sessionId}/achievements`, label: t("nav.achievements"), icon: <TrophyOutlined /> },
  ];
}

/** The session's header: brand, session, its views (from a tablet up), the invite and the account's menu. */
export function Toolbar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [modal, contextHolder] = Modal.useModal();
  const logout = useAuthStore((state) => state.logout);
  const currentUser = useAuthStore((state) => state.user);
  const clearSession = useAppStore((state) => state.clearSession);
  const session = useAppStore((state) => state.session);
  // The profile, not the signed-in user, is refetched when the picture changes.
  const { data: userProfile } = useGetUserProfile(currentUser?.id ?? 0, {
    swr: { enabled: !!currentUser?.id, onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true },
  });
  const destinations = useDestinations(session?.id ?? 0);

  if (!session) {
    return null;
  }

  const signOut = () => {
    logout();
    void navigate("/login");
  };

  const handleLogout = () => {
    if (!currentUser?.is_guest) {
      signOut();
      return;
    }
    // A guest can't sign in again: logging out loses the account.
    void modal.confirm({
      title: t("guest.logoutWarning"),
      okText: t("nav.logout"),
      okButtonProps: { danger: true },
      cancelText: t("common.cancel"),
      onOk: signOut,
    });
  };

  const accountMenu: MenuProps["items"] = [
    { key: "profile", icon: <UserOutlined />, label: t("nav.profile"), onClick: () => void navigate(`/${session.id}/profile/${currentUser?.id ?? ""}`) },
    { key: "settings", icon: <SettingOutlined />, label: t("nav.settings"), onClick: () => void navigate(`/${session.id}/settings`) },
    { key: "rules", icon: <ReadOutlined />, label: t("nav.rules"), onClick: () => void navigate("/rules") },
    { type: "divider" },
    {
      key: "leave",
      icon: <ArrowLeftOutlined />,
      label: t("nav.leave"),
      onClick: () => {
        clearSession();
        void navigate("/");
      },
    },
    { key: "logout", icon: <LogoutOutlined />, label: t("nav.logout"), danger: true, onClick: handleLogout },
  ];

  const me = userProfile ?? currentUser;

  return (
    <header className="app-bar">
      {contextHolder}
      <div className="app-bar-inner">
        <NavLink to={`/${session.id}/dashboard`} className="app-bar-brand" aria-label={t("nav.home")}>
          <BrandLogo width={124} dieWidth={30} alt="" />
        </NavLink>
        <div className="app-bar-session">
          <span className="app-bar-session-label">{t("session.session")}</span>
          <span className="app-bar-session-name" title={session.name}>{session.name}</span>
        </div>
        <nav className="app-bar-nav" aria-label={t("nav.main")}>
          {destinations.map(({ path, label }) => (
            <NavLink key={path} to={path} className="app-bar-link">
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="app-bar-actions">
          {session.join_code && <JoinLinkButton joinCode={session.join_code} active={session.active} />}
          <Dropdown menu={{ items: accountMenu }} trigger={["click"]} placement="bottomRight">
            <button type="button" className="app-bar-account" aria-label={t("nav.account")}>
              <UserAvatar user={me} size={32} />
              <span className="app-bar-account-name">{me?.name}</span>
              <DownOutlined className="app-bar-account-caret" />
            </button>
          </Dropdown>
        </div>
      </div>
    </header>
  );
}

/** The session's views as a tab bar at the bottom of a phone's screen, where the thumb reaches them. */
export function TabBar() {
  const { t } = useTranslation();
  const session = useAppStore((state) => state.session);
  const destinations = useDestinations(session?.id ?? 0);

  if (!session) {
    return null;
  }
  return (
    <nav className="tab-bar" aria-label={t("nav.main")}>
      {destinations.map(({ path, label, icon }) => (
        <NavLink key={path} to={path} className="tab-bar-link">
          <span className="tab-bar-icon" aria-hidden>{icon}</span>
          <span className="tab-bar-label">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
