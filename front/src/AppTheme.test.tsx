import { render, screen } from "@testing-library/react";
import { theme } from "antd";
import { ThemeProvider } from "./AppTheme";

function Sizes() {
  const { token } = theme.useToken();
  return <output>{`${token.controlHeightSM} ${token.controlHeight}`}</output>;
}

const original = window.matchMedia.bind(window);

function pointer(coarse: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({ ...original(query), matches: coarse && query === "(pointer: coarse)" }),
  });
}

afterEach(() => {
  Object.defineProperty(window, "matchMedia", { configurable: true, value: original });
});

it("makes even small controls a finger's size on a touch screen", () => {
  pointer(true);
  render(<ThemeProvider><Sizes /></ThemeProvider>);

  expect(screen.getByRole("status")).toHaveTextContent("44 44");
});

it("keeps small controls compact under a mouse", () => {
  pointer(false);
  render(<ThemeProvider><Sizes /></ThemeProvider>);

  expect(screen.getByRole("status")).toHaveTextContent("36 44");
});
