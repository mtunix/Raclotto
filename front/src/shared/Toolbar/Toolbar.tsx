import { Button, Space, Row, Col, Flex, Typography, Avatar, Popconfirm } from "antd";
import {
  DashboardOutlined,
  SwapOutlined,
  HistoryOutlined,
  PlusOutlined,
  TrophyOutlined,
  SettingOutlined,
  LogoutOutlined,
  ReadOutlined,
  ArrowLeftOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useLocation } from "react-router";
import { useAuthStore } from "../../AuthSlice";
import { useAppStore } from "../../AppSlice";
import { useGetUserProfile } from "../../api/generated/endpoints/users/users";
import type { IngredientForUserDto } from "../../api/generated/model";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { getProfilePictureUrl } from "../../lib/utils/profilePictureUrl";
import { JoinLinkButton } from "../JoinLink/JoinLink";
import { BrandLogo } from "../BrandLogo/BrandLogo";
import "./Toolbar.css";

const { Text } = Typography;

type ToolbarProps = {
  ingredients: IngredientForUserDto[];
  session: string;
  sessionId: string;
  sessionClosed: () => void;
  sessionName?: string;
};

export function Toolbar(props: ToolbarProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const paramsSessionId = useParams<{ sessionId: string }>().sessionId;
  const sessionId = paramsSessionId || props.sessionId;
  const logout = useAuthStore((state) => state.logout);
  const clearSession = useAppStore((state) => state.clearSession);
  const session = useAppStore((state) => state.session);
  const sessionName = props.sessionName || session?.name || "";

  const currentUser = useAuthStore((state) => state.user);
  // The profile, not the signed-in user, is refetched when the picture changes.
  const { data: userProfile } = useGetUserProfile(currentUser?.id ?? 0, {
    swr: { enabled: !!currentUser?.id, onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true },
  });

  const profilePicture =
    userProfile?.profile_picture || currentUser?.profile_picture;
  const userName = currentUser?.name;

  const routes: { [key: number]: string } = {
    0: `/${sessionId}/dashboard`,
    1: `/${sessionId}/generate`,
    2: `/${sessionId}/settings`,
    3: `/${sessionId}/history`,
    4: `/${sessionId}/add`,
    5: `/${sessionId}/achievements`,
  };

  function getActiveRoute(): number {
    const path = location.pathname;
    if (path.includes("/dashboard")) return 0;
    if (path.includes("/generate")) return 1;
    if (path.includes("/settings")) return 2;
    if (path.includes("/history")) return 3;
    if (path.includes("/add")) return 4;
    if (path.includes("/achievements")) return 5;
    return -1;
  }

  function handleProfileClick() {
    const profileRoute = `/${sessionId}/profile${currentUser?.id ? `/${currentUser.id}` : ""}`;
    void navigate(profileRoute);
  }

  function onToolbarClicked(id: number) {
    const route = routes[id];
    if (route) {
      // Only navigate if not already on this route
      // If already active, do nothing (don't deactivate)
      if (getActiveRoute() !== id) {
        void navigate(route);
      }
    }
  }

  const activeRoute = getActiveRoute();

  function handleLogout() {
    logout();
    void navigate("/login");
  }

  function handleLeaveSession() {
    clearSession();
    void navigate("/");
  }

  const buttonProps = [
    { id: 0, icon: <DashboardOutlined />, label: t("common.dashboard") },
    { id: 1, icon: <SwapOutlined />, label: t("common.shuffle") },
    { id: 3, icon: <HistoryOutlined />, label: t("common.history") },
    {
      id: 4,
      icon: <PlusOutlined />,
      label: t("ingredient.ingredients"),
    },
    { id: 5, icon: <TrophyOutlined />, label: t("common.achievements") },
    { id: 2, icon: <SettingOutlined />, label: t("common.settings") },
  ];

  return (
    <Space
      orientation="vertical"
      size="small"
      className="full-width mb-0"
    >
      {/* Desktop: Session info above toolbar */}
      <Row align="middle" gutter={16} className="toolbar-session-row-desktop">
        <Col span={24}>
          <Flex align="center" gap="middle" className="full-width">
            <BrandLogo width={220} dieWidth={72} className="toolbar-logo-desktop" />
            <Flex vertical gap={4}>
              <Space>
                <Text type="secondary" className="toolbar-session-title">{t("session.session")}:</Text>
                <Text strong className="toolbar-session-title">{sessionName}</Text>
              </Space>
              <Space size="small">
                <Button type="default" icon={<ArrowLeftOutlined />} onClick={handleLeaveSession} size="small">
                  {t("session.leave")}
                </Button>
                <Button type="default" icon={<ReadOutlined />} onClick={() => navigate("/rules")} size="small">
                  {t("rules.title")}
                </Button>
                {session?.join_code && <JoinLinkButton joinCode={session.join_code} active={session.active} />}
              </Space>
            </Flex>
            <Avatar
              src={getProfilePictureUrl(profilePicture)}
              size={{ xs: 64, sm: 64, md: 128, lg: 128, xl: 128, xxl: 128 }}
              className="toolbar-profile-avatar toolbar-profile-avatar-desktop"
              onClick={handleProfileClick}
            >
              {!profilePicture && (
                <span className="toolbar-profile-avatar-text">
                  {userName?.charAt(0)?.toUpperCase() || "U"}
                </span>
              )}
            </Avatar>
          </Flex>
        </Col>
      </Row>

      {/* Phone: logo, session name, and its actions as icons in one row */}
      <Flex
        className="toolbar-session-row-mobile full-width mb-8"
        align="center"
        gap={8}
      >
        <BrandLogo width={220} dieWidth={52} className="toolbar-logo-mobile" />
        <Flex vertical gap={4} align="flex-start" className="toolbar-session-mobile">
          <Text strong ellipsis className="toolbar-session-name">
            {sessionName}
          </Text>
          <Flex gap={8}>
            <Button type="default" icon={<ArrowLeftOutlined />} onClick={handleLeaveSession} className="toolbar-button">
              <span className="toolbar-button-label">{t("session.leave")}</span>
            </Button>
            <Button type="default" icon={<ReadOutlined />} onClick={() => navigate("/rules")} className="toolbar-button">
              <span className="toolbar-button-label">{t("rules.title")}</span>
            </Button>
            {session?.join_code && <JoinLinkButton joinCode={session.join_code} active={session.active} />}
          </Flex>
        </Flex>
        <Avatar
          src={getProfilePictureUrl(profilePicture)}
          size={64}
          className="toolbar-profile-avatar"
          onClick={handleProfileClick}
        >
          {!profilePicture && (
            <span className="toolbar-profile-avatar-initial">
              {userName?.charAt(0)?.toUpperCase() || "U"}
            </span>
          )}
        </Avatar>
      </Flex>

      {/* Toolbar buttons row */}
      <Row>
        <Col span={24}>
          <Flex
            wrap="wrap"
            gap="small"
            justify="space-between"
            align="center"
            className="toolbar-buttons-container full-width"
          >
            <div className="toolbar-buttons-space">
              {buttonProps.map(({ id, icon, label }) => (
                <Button
                  key={id}
                  type={activeRoute === id ? "primary" : "default"}
                  icon={icon}
                  onClick={() => onToolbarClicked(id)}
                  className="toolbar-button"
                >
                  <span className="toolbar-button-label">{label}</span>
                </Button>
              ))}
            </div>
            {currentUser?.is_guest ? (
              // A guest can't sign in again: logging out loses the account.
              <Popconfirm
                title={t("guest.logoutWarning")}
                okText={t("auth.logout")}
                okButtonProps={{ danger: true }}
                cancelText={t("common.cancel")}
                onConfirm={handleLogout}
              >
                <Button type="default" danger icon={<LogoutOutlined />} className="toolbar-logout-button">
                  <span className="toolbar-button-label">{t("auth.logout")}</span>
                </Button>
              </Popconfirm>
            ) : (
              <Button
                type="default"
                danger
                icon={<LogoutOutlined />}
                onClick={handleLogout}
                className="toolbar-logout-button"
              >
                <span className="toolbar-button-label">{t("auth.logout")}</span>
              </Button>
            )}
          </Flex>
        </Col>
      </Row>
    </Space>
  );
}
