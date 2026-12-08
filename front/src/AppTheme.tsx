import { useSyncExternalStore, type ReactNode } from "react";
import { App, ConfigProvider, theme, type ConfigProviderProps, type ThemeConfig } from "antd";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the system asks for a dark theme, following it when it changes. */
export function usePrefersDark(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(DARK_QUERY).matches, () => false);
}

/** Sizes shared by both schemes; the app's own CSS reads them as `--ant-*` and `--rc-*` (tokens.css). */
const token: ThemeConfig["token"] = {
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif",
  fontSize: 16,
  borderRadiusXS: 4,
  borderRadiusSM: 8,
  borderRadius: 12,
  borderRadiusLG: 16,
  // Touch first: every control is at least a 44px target.
  controlHeightSM: 36,
  controlHeight: 44,
  controlHeightLG: 52,
  motionEaseInOut: "cubic-bezier(0.4, 0, 0.2, 1)",
  fontSizeHeading1: 32,
  fontSizeHeading2: 28,
  fontSizeHeading3: 24,
  fontSizeHeading4: 20,
  fontSizeHeading5: 16,
};

const components: ThemeConfig["components"] = {
  Button: {
    fontWeight: 500,
    paddingInline: 20,
    paddingInlineLG: 24,
    paddingInlineSM: 16,
    primaryShadow: "none",
    defaultShadow: "none",
    dangerShadow: "none",
    // Ghost buttons sit on the accent gradient in either scheme.
    defaultGhostColor: "#ffffff",
    defaultGhostBorderColor: "rgb(255 255 255 / 0.7)",
  },
  Card: { headerFontSize: 20, headerHeight: 64, headerPadding: 24, bodyPadding: 24, bodyPaddingSM: 16, headerPaddingSM: 16 },
  Collapse: { headerPadding: "16px 20px", contentPadding: "20px" },
  Input: { paddingInline: 16, paddingInlineLG: 20 },
  Modal: { titleFontSize: 20 },
  Segmented: { trackPadding: 4 },
  Tabs: { titleFontSize: 16, horizontalItemPadding: "12px 20px", horizontalMargin: "0 0 24px 0" },
};

const light: ThemeConfig = {
  algorithm: theme.defaultAlgorithm,
  token: { ...token, colorPrimary: "#0071e3", colorText: "#1d1d1f", colorBgLayout: "#f5f5f7", colorBorder: "#d2d2d7" },
  components,
};

const dark: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: { ...token, colorPrimary: "#0a84ff", colorBgLayout: "#000000", colorBgContainer: "#1c1c1e", colorBgElevated: "#2c2c2e" },
  components,
};

const card: ConfigProviderProps["card"] = { variant: "borderless", style: { boxShadow: "var(--rc-shadow-1)" } };

/** antd's theme, light or dark as the system prefers; its tokens are CSS variables (`--ant-*`) below it. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider theme={usePrefersDark() ? dark : light} card={card}>
      {children}
    </ConfigProvider>
  );
}

/** The theme around the whole app: antd's App element carries the variables to the app's own CSS. */
export function AppTheme({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <App className="app-theme">{children}</App>
    </ThemeProvider>
  );
}
