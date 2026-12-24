
import React, { useEffect, useRef } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { COLORS } from "../theme/colors";

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 6, tension: 50, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true }),
    ]).start();

    const t = setTimeout(onDone, 1450);
    return () => clearTimeout(t);
  }, [onDone, opacity, scale]);

  return (
    <LinearGradient colors={["#161B45", "#2B2E70", "#53408D"]} style={styles.root}>
      <Animated.View style={[styles.center, { transform: [{ scale }], opacity }]}>
        <View style={styles.iconFrame}>
          <Image source={require("../../assets/peraia-logo.png")} style={styles.logo} />
        </View>
        <Text style={styles.title}>Peraia</Text>
        <Text style={styles.tagline}>Feel heard. Understand yourself.{'\n'}Find meaningful connection.</Text>
        <Text style={styles.tiny}>Your AI companion</Text>
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center" },
  iconFrame: { width: 118, height: 118, borderRadius: 34, padding: 4, backgroundColor: "rgba(255,255,255,0.10)" },
  logo: { width: "100%", height: "100%", borderRadius: 30 },
  title: { color: COLORS.white, fontSize: 44, fontWeight: "900", marginTop: 20 },
  tagline: { color: "#DDE0F8", textAlign: "center", fontSize: 13, lineHeight: 20, marginTop: 10 },
  tiny: { color: "#AEB5DB", fontSize: 10, marginTop: 30, fontWeight: "700", letterSpacing: 1 },
});
