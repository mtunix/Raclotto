/** The Melt palette: rind orange to press, cheese yellow to reward, herb green for done; tokens.css repeats what CSS outside antd needs, and the recap's image paints with it. */
export const melt = {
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

export type Palette = (typeof melt)["light"];
