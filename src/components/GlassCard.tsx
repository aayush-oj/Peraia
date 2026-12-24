
import React from "react";
import { Platform, StyleSheet, View, ViewStyle } from "react-native";
import { COLORS, RADII, SHADOW } from "../theme/colors";

export function GlassCard({
  children,
  style,
  dark = false,
  strong = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  dark?: boolean;
  strong?: boolean;
}) {
  return (
    <View
      style={[
        styles.card,
        dark ? styles.dark : null,
        strong ? SHADOW.strong : SHADOW.soft,
        Platform.OS === "web" ? ({ backdropFilter: "blur(20px)" } as any) : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.lg,
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.86)",
    overflow: "hidden",
  },
  dark: {
    backgroundColor: COLORS.glassDark,
    borderColor: "rgba(255,255,255,0.08)",
  },
});
