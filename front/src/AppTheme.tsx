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

/** The Melt palette: rind orange to press, cheese yellow to reward; tokens.css repeats what CSS outside antd needs. */
const melt = {
  light: {
    primary: "#B45309",
    onPrimary: "#FFFFFF",
    text: "#2A1F14",
    textSecondary: "#6B5D4F",
    layout: "#FFFBF0",
    container: "#FFFFFF",
    elevated: "#FFFFFF",
    border: "#E2D5BF",
    borderSecondary: "#EDE3D1",
  },
  dark: {
    primary: "#F59E0B",
    onPrimary: "#1C1305",
    text: "#F5EEE3",
    textSecondary: "#B3A594",
    layout: "#17130E",
    container: "#221C15",
    elevated: "#2C251C",
    border: "#4A3E32",
    borderSecondary: "#3A3027",
  },
};

type Palette = (typeof melt)["light"];

/** Sizes shared by both schemes; the app's own CSS reads them as `--ant-*` and `--rc-*` (tokens.css). */
const token: ThemeConfig["token"] = {
  fontFamily: "'Inter Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  fontSize: 16,
  borderRadiusXS: 6,
  borderRadiusSM: 10,
  borderRadius: 14,
  borderRadiusLG: 18,
  // Under a mouse small controls may be compact; on touch screens they grow (`touch`).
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

function colors(p: Palette): ThemeConfig["token"] {
  return {
    colorPrimary: p.primary,
    colorInfo: p.primary,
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

function components(p: Palette): ThemeConfig["components"] {
  return {
    Button: {
      fontWeight: 600,
      paddingInline: 20,
      paddingInlineLG: 24,
      paddingInlineSM: 16,
      primaryColor: p.onPrimary,
      primaryShadow: "none",
      defaultShadow: "none",
      dangerShadow: "none",
      // Ghost buttons sit on the primary colour.
      defaultGhostColor: p.onPrimary,
      defaultGhostBorderColor: p.onPrimary,
    },
    Card: { headerFontSize: 20, headerHeight: 64, headerPadding: 24, bodyPadding: 24, bodyPaddingSM: 16, headerPaddingSM: 16 },
    Collapse: { headerPadding: "16px 20px", contentPadding: "20px" },
    Input: { paddingInline: 16, paddingInlineLG: 20 },
    Modal: { titleFontSize: 20 },
    Segmented: { trackPadding: 4 },
    Tabs: { titleFontSize: 16, horizontalItemPadding: "12px 20px", horizontalMargin: "0 0 24px 0" },
  };
}

function config(algorithm: ThemeConfig["algorithm"], p: Palette, onTouch: boolean): ThemeConfig {
  const base = components(p);
  if (!onTouch) {
    return { algorithm, token: { ...token, ...colors(p) }, components: base };
  }
  // On a touch screen every control is a target of at least 44px, small ones and the rating's stars too.
  return {
    algorithm,
    token: { ...token, ...colors(p), controlHeightSM: 44 },
    components: { ...base, Segmented: { ...base?.Segmented, controlHeight: 52 }, Rate: { starSize: 32 } },
  };
}

// Built once each, so the provider's theme keeps its identity between renders.
const themes = {
  light: { mouse: config(theme.defaultAlgorithm, melt.light, false), touch: config(theme.defaultAlgorithm, melt.light, true) },
  dark: { mouse: config(theme.darkAlgorithm, melt.dark, false), touch: config(theme.darkAlgorithm, melt.dark, true) },
};

const card: ConfigProviderProps["card"] = {
  variant: "borderless",
  style: { boxShadow: "var(--rc-shadow-1)" },
  classNames: { title: "display-face" },
};
// Titles and figures in the display face (App.css).
const modal: ConfigProviderProps["modal"] = { classNames: { title: "display-face" } };
const statistic: ConfigProviderProps["statistic"] = { classNames: { content: "display-face" } };

/**
 * antd's theme, light or dark as the system prefers, sized for touch where that is the pointer; its tokens
 * are CSS variables (`--ant-*`) below it. Its styles sit in the `antd` cascade layer, so the app's own CSS
 * wins over them by class alone (index.css).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = themes[usePrefersDark() ? "dark" : "light"];
  return (
    <StyleProvider layer>
      <ConfigProvider theme={useMediaQuery(TOUCH_QUERY) ? scheme.touch : scheme.mouse} card={card} modal={modal} statistic={statistic}>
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
