
import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

export function LiquidBackdrop({ children }: { children: React.ReactNode }) {
  const floatA = useRef(new Animated.Value(0)).current;
  const floatB = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = (v: Animated.Value, distance: number, duration: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration, useNativeDriver: true }),
        ]),
      ).start();

    loop(floatA, 1, 4200);
    loop(floatB, 1, 5200);
  }, [floatA, floatB]);

  const yA = floatA.interpolate({ inputRange: [0, 1], outputRange: [0, -24] });
  const yB = floatB.interpolate({ inputRange: [0, 1], outputRange: [0, 18] });

  return (
    <View style={styles.root}>
      <LinearGradient colors={["#F7F4EE", "#F1F0FF", "#FFF0EB"]} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.blobA, { transform: [{ translateY: yA }] }]} />
      <Animated.View style={[styles.blobB, { transform: [{ translateY: yB }] }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden" },
  blobA: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(167,139,250,0.12)",
    top: -120,
    right: -80,
  },
  blobB: {
    position: "absolute",
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: "rgba(255,184,167,0.10)",
    bottom: 100,
    left: -120,
  },
});
