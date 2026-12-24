import React from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";

type IconName =
  | "send"
  | "video"
  | "phone"
  | "back"
  | "chevronDown"
  | "doubleCheck"
  | "plus"
  | "camera"
  | "mic"
  | "smile";

export function PeraiaSvgIcon({
  name,
  size = 22,
  color = "#6366F1",
  strokeWidth = 2.2,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const common = {
    stroke: color,
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };

  if (name === "send") {
    return (
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Path
          d="M4.8 4.8 35 18.9c1.6.75 1.6 2.45 0 3.2L4.8 36.2c-1.55.72-3-.85-2.2-2.35l6.25-11.75L2.6 7.15c-.8-1.5.65-3.07 2.2-2.35Z"
          fill={color}
          stroke="none"
        />
        <Path d="m9.2 21.4 13.5-1.25" stroke="#fff" strokeWidth={2.35} strokeLinecap="round" />
      </Svg>
    );
  }

  if (name === "video" || name === "camera") {
    return (
      <Svg width={size} height={size} viewBox="0 0 28 24">
        <Rect x="2.5" y="5.2" width="15.8" height="13.6" rx="3" {...common} />
        <Path d="m18.3 9.2 7.2-4.1v13.8l-7.2-4.1" {...common} />
      </Svg>
    );
  }

  if (name === "phone") {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d="M7.1 3.2 9.4 5c.7.5.9 1.4.6 2.2l-1 2.1c1.3 2.8 3.1 4.6 5.9 5.9l2.1-1c.8-.3 1.7-.1 2.2.6l1.8 2.3c.6.8.5 1.9-.2 2.6l-1.4 1.4c-.7.7-1.8 1-2.8.6C9.2 19.6 4.4 14.8 2.3 7.4c-.3-1 0-2.1.6-2.8l1.4-1.4c.8-.7 1.9-.8 2.8 0Z"
          {...common}
        />
      </Svg>
    );
  }

  if (name === "back") {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M15.2 4.9 8.1 12l7.1 7.1" {...common} strokeWidth={2.35} />
      </Svg>
    );
  }

  if (name === "chevronDown") {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="m6.3 9.1 5.7 5.8 5.7-5.8" {...common} strokeWidth={2.15} />
      </Svg>
    );
  }

  if (name === "doubleCheck") {
    return (
      <Svg width={size} height={size} viewBox="0 0 28 20">
        <Path d="m2.1 10.1 3.5 3.5 6.6-7.2" {...common} strokeWidth={strokeWidth} />
        <Path d="m10.9 10.5 3.4 3.1L25.8 3.2" {...common} strokeWidth={strokeWidth} />
      </Svg>
    );
  }

  if (name === "plus") {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M12 5v14M5 12h14" {...common} strokeWidth={2.3} />
      </Svg>
    );
  }

  if (name === "mic") {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Rect x="8" y="3.2" width="8" height="11.5" rx="4" {...common} />
        <Path d="M5.3 11.2a6.7 6.7 0 0 0 13.4 0M12 17.9v3.1M8.6 21h6.8" {...common} />
      </Svg>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="12" cy="12" r="8.6" {...common} />
      <Path d="M8.6 10h.01M15.4 10h.01" stroke={color} strokeWidth={3} strokeLinecap="round" />
      <Path d="M8.6 14a4.1 4.1 0 0 0 6.8 0" {...common} />
    </Svg>
  );
}
