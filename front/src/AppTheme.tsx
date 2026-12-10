import { useSyncExternalStore, type ReactNode } from "react";
import { StyleProvider } from "@ant-design/cssinjs";
import { App, ConfigProvider, theme, type ConfigProviderProps, type ThemeConfig } from "antd";

const DARK_QUERY = "(prefers-color-scheme: dark)";
const TOUCH_QUERY = "(pointer: coarse)";

/** Whether `query` matches, following it when it changes. */
function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Whether the system asks for a dark theme, following it when it changes. */
export function usePrefersDark(): boolean {
  return useMediaQuery(DARK_QUERY);
}

/** The Melt palette: rind orange to press, cheese yellow to reward, herb green for done; tokens.css repeats what CSS outside antd needs. */
const melt = {
  light: {
    primary: "#B45309",
    onPrimary: "#FFFFFF",
    success: "#4D7C0F",
    text: "#2A1F14",
    textSecondary: "#6B5D4F",
    layout: "#FFFBF0",
    container: "#FFFFFF",
    elevated: "#FFFFFF",
    border: "#E2D5BF",
    borderSecondary: "#EDE3D1",
    starEmpty: "#968670",
  },
  dark: {
    primary: "#F59E0B",
    onPrimary: "#1C1305",
    success: "#8DB33A",
    text: "#F5EEE3",
    textSecondary: "#B3A594",
    layout: "#17130E",
    container: "#221C15",
    elevated: "#2C251C",
    border: "#4A3E32",
    borderSecondary: "#3A3027",
    starEmpty: "#8C7B68",
  },
};

type Palette = (typeof melt)["light"];

/**
 * Sizes for either pointer: compact under a mouse, finger-sized on a touch screen, where every control is a
 * target of at least 44px, small ones and the rating's stars too. The app's own CSS reads them as `--ant-*`,
 * and its own scales follow the same pointer (tokens.css).
 */
const density = {
  mouse: {
    token: {
      fontSize: 14,
      borderRadiusXS: 4,
      borderRadiusSM: 8,
      borderRadius: 10,
      borderRadiusLG: 14,
      controlHeightSM: 28,
      controlHeight: 36,
      controlHeightLG: 44,
      fontSizeHeading1: 28,
      fontSizeHeading2: 24,
      fontSizeHeading3: 20,
      fontSizeHeading4: 18,
      fontSizeHeading5: 14,
    },
    components: {
      Button: { paddingInline: 16, paddingInlineLG: 20, paddingInlineSM: 12 },
      Card: { headerFontSize: 18, headerHeight: 52, headerPadding: 20, bodyPadding: 20, bodyPaddingSM: 12, headerPaddingSM: 12 },
      Collapse: { headerPadding: "12px 16px", contentPadding: "16px" },
      Input: { paddingInline: 12, paddingInlineLG: 16 },
      Modal: { titleFontSize: 18 },
      Tabs: { titleFontSize: 14, horizontalItemPadding: "10px 16px", horizontalMargin: "0 0 16px 0" },
    },
  },
  touch: {
    token: {
      fontSize: 16,
      borderRadiusXS: 6,
      borderRadiusSM: 10,
      borderRadius: 14,
      borderRadiusLG: 18,
      controlHeightSM: 44,
      controlHeight: 44,
      controlHeightLG: 52,
      fontSizeHeading1: 32,
      fontSizeHeading2: 28,
      fontSizeHeading3: 24,
      fontSizeHeading4: 20,
      fontSizeHeading5: 16,
    },
    components: {
      Button: { paddingInline: 20, paddingInlineLG: 24, paddingInlineSM: 16 },
      Card: { headerFontSize: 20, headerHeight: 64, headerPadding: 24, bodyPadding: 24, bodyPaddingSM: 16, headerPaddingSM: 16 },
      Collapse: { headerPadding: "16px 20px", contentPadding: "20px" },
      Input: { paddingInline: 16, paddingInlineLG: 20 },
      Modal: { titleFontSize: 20 },
      Tabs: { titleFontSize: 16, horizontalItemPadding: "12px 20px", horizontalMargin: "0 0 24px 0" },
      Segmented: { controlHeight: 52 },
      Rate: { starSize: 32 },
    },
  },
} satisfies Record<string, { token: ThemeConfig["token"]; components: ThemeConfig["components"] }>;

type Density = keyof typeof density;

const token: ThemeConfig["token"] = {
  fontFamily: "'Inter Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  motionEaseInOut: "cubic-bezier(0.4, 0, 0.2, 1)",
};

function colors(p: Palette): ThemeConfig["token"] {
  return {
    colorPrimary: p.primary,
    colorInfo: p.primary,
    colorSuccess: p.success,
    colorLink: p.primary,
    colorText: p.text,
    colorTextSecondary: p.textSecondary,
    colorBgLayout: p.layout,
    colorBgContainer: p.container,
    colorBgElevated: p.elevated,
    colorBorder: p.border,
    colorBorderSecondary: p.borderSecondary,
  };
}

function config(algorithm: ThemeConfig["algorithm"], p: Palette, d: Density): ThemeConfig {
  const sized: ThemeConfig["components"] = density[d].components;
  return {
    algorithm,
    token: { ...token, ...density[d].token, ...colors(p) },
    components: {
      ...sized,
      Button: {
        ...sized?.Button,
        fontWeight: 600,
        primaryColor: p.onPrimary,
        primaryShadow: "none",
        defaultShadow: "none",
        dangerShadow: "none",
        // Ghost buttons sit on the primary colour.
        defaultGhostColor: p.onPrimary,
        defaultGhostBorderColor: p.onPrimary,
      },
      Segmented: { ...sized?.Segmented, trackPadding: 4 },
      // An empty star keeps 3:1 against every surface it sits on (WCAG 1.4.11): it is the control's state.
      Rate: { ...sized?.Rate, starBg: p.starEmpty },
    },
  };
}

// Built once each, so the provider's theme keeps its identity between renders.
const themes = {
  light: { mouse: config(theme.defaultAlgorithm, melt.light, "mouse"), touch: config(theme.defaultAlgorithm, melt.light, "touch") },
  dark: { mouse: config(theme.darkAlgorithm, melt.dark, "mouse"), touch: config(theme.darkAlgorithm, melt.dark, "touch") },
};

const card: ConfigProviderProps["card"] = {
  variant: "borderless",
  style: { boxShadow: "var(--rc-shadow-1)" },
};
// Figures in the display face (App.css); titles stay in Inter, where an "i" can't pass for an "l".
const statistic: ConfigProviderProps["statistic"] = { classNames: { content: "display-face" } };

/**
 * antd's theme, light or dark as the system prefers, compact under a mouse and finger-sized on a touch screen; its tokens
 * are CSS variables (`--ant-*`) below it. Its styles sit in the `antd` cascade layer, so the app's own CSS
 * wins over them by class alone (index.css).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = themes[usePrefersDark() ? "dark" : "light"];
  return (
    <StyleProvider layer>
      <ConfigProvider theme={useMediaQuery(TOUCH_QUERY) ? scheme.touch : scheme.mouse} card={card} statistic={statistic}>
        {children}
      </ConfigProvider>
    </StyleProvider>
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
