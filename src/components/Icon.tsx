
import React from "react";
import { Text, TextStyle } from "react-native";

const GLYPHS = {
  home: "⌂",
  chat: "◌",
  plans: "✦",
  user: "◉",
  bell: "♢",
  mic: "◍",
  send: "➜",
  heart: "♡",
  heartFill: "♥",
  shield: "⬢",
  clock: "◷",
  sun: "☼",
  moon: "☾",
  chevron: "›",
  back: "‹",
  plus: "+",
  dots: "⋯",
  check: "✓",
  search: "⌕",
  settings: "⚙",
  spark: "✧",
  lock: "◇",
  globe: "◎",
  memory: "◈",
  pause: "Ⅱ",
  play: "▶",
} as const;

export function Icon({
  name,
  size = 20,
  color = "#6366F1",
  style,
}: {
  name: keyof typeof GLYPHS;
  size?: number;
  color?: string;
  style?: TextStyle;
}) {
  return (
    <Text
      accessible={false}
      style={[{ fontSize: size, lineHeight: size + 3, color, fontWeight: "700" }, style]}
    >
      {GLYPHS[name]}
    </Text>
  );
}
