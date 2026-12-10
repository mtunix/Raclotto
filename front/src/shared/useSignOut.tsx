import { Modal } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuthStore } from "../AuthSlice";

/** Signing out to the login page; a guest confirms first, since they can't sign in again. Render `contextHolder`. */
export function useSignOut() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [modal, contextHolder] = Modal.useModal();
  const logout = useAuthStore((state) => state.logout);
  const isGuest = useAuthStore((state) => state.user?.is_guest ?? false);

  const signOut = () => {
    logout();
    void navigate("/login");
  };

  const requestSignOut = () => {
    if (!isGuest) {
      signOut();
      return;
    }
    void modal.confirm({
      title: t("guest.logoutWarning"),
      okText: t("nav.logout"),
      okButtonProps: { danger: true },
      cancelText: t("common.cancel"),
      onOk: signOut,
    });
  };

  return { signOut: requestSignOut, contextHolder };
}
