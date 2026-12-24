
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS, RADII } from "../theme/colors";
import { Icon } from "./Icon";

export function TopBar({
  title = "Peraia",
  subtitle = "Your AI companion",
  onBell,
  onBack,
  dark = false,
  rightLabel,
  rightContent,
}: {
  title?: string;
  subtitle?: string;
  onBell?: () => void;
  onBack?: () => void;
  dark?: boolean;
  rightLabel?: string;
  rightContent?: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.left}>
        {onBack ? (
          <Pressable onPress={onBack} style={styles.iconButton}>
            <Icon name="back" size={28} color={dark ? COLORS.white : COLORS.midnight} />
          </Pressable>
        ) : (
          <Image source={require("../../assets/peraia-logo.png")} style={styles.logo} />
        )}
        <View>
          <Text style={[styles.title, dark && { color: COLORS.white }]}>{title}</Text>
          <Text style={[styles.subtitle, dark && { color: "#B7BDD7" }]}>{subtitle}</Text>
        </View>
      </View>
      {rightContent ? (
        <View style={styles.rightContent}>{rightContent}</View>
      ) : rightLabel ? (
        <Text style={[styles.rightLabel, dark && { color: "#D8DBF5" }]}>{rightLabel}</Text>
      ) : (
        <Pressable onPress={onBell} style={[styles.bell, dark && styles.bellDark]}>
          <Icon name="bell" size={18} color={dark ? COLORS.white : COLORS.midnight} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  left: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 39, height: 39, borderRadius: 12 },
  title: { color: COLORS.text, fontSize: 19, fontWeight: "900" },
  subtitle: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  rightContent: { alignItems: "center", justifyContent: "center" },
  bell: {
    width: 42,
    height: 42,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.78)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.9)",
  },
  bellDark: { backgroundColor: "rgba(255,255,255,0.10)", borderColor: "rgba(255,255,255,0.14)" },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  rightLabel: { color: COLORS.textMuted, fontSize: 12, fontWeight: "700" },
});
